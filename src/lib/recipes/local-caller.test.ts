import { test } from "node:test";
import assert from "node:assert/strict";
import { isLocalCaller } from "./local-caller";

test("this machine and the house network are local", () => {
  for (const ip of [null, undefined, "", "127.0.0.1", "::1", "::ffff:127.0.0.1", "::ffff:172.17.0.1", "172.18.0.1",
    "10.0.0.5", "192.168.1.235", "[::1]", "fd12:3456::1", "fe80::1", "172.17.0.1, 10.0.0.1"]) {
    assert.equal(isLocalCaller(ip), true, String(ip));
  }
});

test("anything that came in from the internet is not", () => {
  for (const ip of ["8.8.8.8", "203.0.113.7, 172.17.0.1", "::ffff:8.8.8.8", "2001:db8::1", "172.32.0.1", "192.169.0.1",
    "11.0.0.1", "not-an-ip", "127.0.0.1.evil"]) {
    assert.equal(isLocalCaller(ip), false, ip);
  }
});
