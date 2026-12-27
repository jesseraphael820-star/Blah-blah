import { describe, expect, it } from 'vitest';
import { allowsFraming, assertPublic, isPrivate, readPage } from './webGateway';

describe('web gateway', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1'])('treats %s as private', (ip) => expect(isPrivate(ip)).toBe(true));
  it.each(['93.184.216.34', '1.1.1.1', '2606:4700::1111'])('treats %s as public', (ip) => expect(isPrivate(ip)).toBe(false));
  it.each(['http://localhost/', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://router/', 'http://example.com:22/', 'https://user:pw@example.com/', 'file:///etc/passwd', 'ftp://example.com/'])('refuses %s', (u) => expect(() => assertPublic(new URL(u))).toThrow());
  it('accepts ordinary addresses', () => expect(() => assertPublic(new URL('https://example.com/a?b=c'))).not.toThrow());
  it('rejects nonsense without connecting', async () => { await expect(readPage('nonsense')).rejects.toThrow('valid address'); await expect(readPage('http://localhost/')).rejects.toThrow('private'); });
  it('obeys each site’s framing rules', () => {
    expect(allowsFraming({})).toBe(true); expect(allowsFraming({ 'x-frame-options': 'DENY' })).toBe(false); expect(allowsFraming({ 'x-frame-options': 'SAMEORIGIN' })).toBe(false);
    expect(allowsFraming({ 'content-security-policy': "default-src 'self'; frame-ancestors 'none'" })).toBe(false); expect(allowsFraming({ 'content-security-policy': 'frame-ancestors https://partner.example' })).toBe(false);
    expect(allowsFraming({ 'content-security-policy': "script-src 'self'" })).toBe(true); expect(allowsFraming({ 'content-security-policy': 'frame-ancestors *', 'x-frame-options': 'DENY' })).toBe(true);
  });
});
