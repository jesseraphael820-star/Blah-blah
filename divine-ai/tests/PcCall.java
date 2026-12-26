import com.divine.ai.Net;
/** java PcCall host código json -> "status\ncorpo" */
public class PcCall {
    public static void main(String[] a) throws Exception {
        try {
            Net.Reply r = new Net().pc("t", a[0], a[1], a[2], 60000);
            System.setOut(new java.io.PrintStream(System.out, true, "UTF-8"));
            System.out.print(r.status + "\n" + r.body);
        } catch (Exception e) { System.out.print("0\n" + e.getMessage()); }
    }
}
