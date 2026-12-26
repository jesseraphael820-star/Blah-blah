package com.divine.ai;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Rede sem dependência do Android, para poder ser testada numa JVM comum. */
public class Net {
    public static class Reply {
        public int status;
        public String body = "";
        public String signature;
    }

    private final Map<String, HttpURLConnection> active = new ConcurrentHashMap<String, HttpURLConnection>();

    public Reply http(String id, String method, String url, Map<String, String> headers, String body, int readMs)
            throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        active.put(id, c);
        try {
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(readMs);
            c.setRequestMethod(method);
            for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
            if (body != null) {
                byte[] data = body.getBytes("UTF-8");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(data.length);
                c.getOutputStream().write(data);
                c.getOutputStream().close();
            }
            Reply r = new Reply();
            r.status = c.getResponseCode();
            r.signature = c.getHeaderField("X-Divine-Sig");
            InputStream in = r.status >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in != null) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
                r.body = out.toString("UTF-8");
            }
            return r;
        } finally {
            active.remove(id);
            c.disconnect();
        }
    }

    /**
     * Chamada ao PC: pede um nonce de uso único, assina nonce + corpo com o código
     * de pareamento e confere a assinatura da resposta. O código nunca vai pela rede.
     */
    public Reply pc(String id, String host, String code, String body, int readMs) throws Exception {
        String base = "http://" + host;
        Map<String, String> h = new ConcurrentHashMap<String, String>();
        Reply n = http(id, "GET", base + "/nonce", h, null, 8000);
        if (n.status != 200) throw new IOException("O PC respondeu " + n.status);
        String nonce = n.body.trim();
        String key = code.replaceAll("[^A-Za-z0-9]", "").toUpperCase(java.util.Locale.ROOT);
        if (key.isEmpty()) throw new IOException("Código de pareamento vazio");
        h.put("Content-Type", "application/json");
        h.put("X-Divine-Nonce", nonce);
        h.put("X-Divine-Sig", sign(key, nonce + "\nQ\n" + body));
        Reply r = http(id, "POST", base + "/tool", h, body, readMs);
        if (r.status == 401) throw new IOException("Código de pareamento errado");
        String want = sign(key, nonce + "\nR\n" + r.body);
        if (r.signature == null || !MessageDigest.isEqual(want.getBytes("UTF-8"), r.signature.getBytes("UTF-8")))
            throw new IOException("A resposta não veio do seu PC (assinatura inválida)");
        return r;
    }

    public void cancel(String id) {
        HttpURLConnection c = active.get(id);
        if (c != null) c.disconnect();
    }

    static String sign(String key, String text) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key.getBytes("UTF-8"), "HmacSHA256"));
        StringBuilder s = new StringBuilder();
        for (byte b : m.doFinal(text.getBytes("UTF-8"))) s.append(String.format("%02x", b & 0xff));
        return s.toString();
    }
}
