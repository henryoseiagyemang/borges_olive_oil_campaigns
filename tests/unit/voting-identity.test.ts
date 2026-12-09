import { describe, expect, it } from "vitest";
import { clientIp, hashValue, networkOf, newDeviceId, readDevice, signDevice, voterKey } from "@/modules/voting/identity";
import { voteMessage } from "@/modules/voting/lib";

const SECRET = "s".repeat(64);
const SALT = "t".repeat(64);

describe("device cookie", () => {
  it("round-trips a signed device id", () => {
    const id = newDeviceId();
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(readDevice(signDevice(id, SECRET), SECRET)).toBe(id);
  });
  it("rejects tampered, foreign or malformed cookies", () => {
    const id = newDeviceId();
    const cookie = signDevice(id, SECRET);
    const other = newDeviceId();
    expect(readDevice(`${other}.${cookie.split(".")[1]}`, SECRET)).toBeNull();
    expect(readDevice(cookie, "x".repeat(64))).toBeNull();
    expect(readDevice("garbage", SECRET)).toBeNull();
    expect(readDevice(undefined, SECRET)).toBeNull();
  });
});

describe("voter key and hashing", () => {
  it("uses the account when signed in, otherwise a salted device hash", () => {
    const deviceId = newDeviceId();
    expect(voterKey({ userId: "6f1c1d0e-8d55-4c86-9d6b-6f3d2c5e9a01", deviceId, salt: SALT })).toBe("u:6f1c1d0e-8d55-4c86-9d6b-6f3d2c5e9a01");
    const key = voterKey({ deviceId, salt: SALT });
    expect(key).toMatch(/^d:[0-9a-f]{64}$/);
    expect(key).not.toContain(deviceId);
    expect(voterKey({ deviceId, salt: SALT })).toBe(key);
  });
  it("hashes are salted and kind-separated", () => {
    expect(hashValue(SALT, "ip", "1.2.3.4")).not.toBe(hashValue(SALT, "net", "1.2.3.4"));
    expect(hashValue(SALT, "ip", "1.2.3.4")).not.toBe(hashValue("u".repeat(64), "ip", "1.2.3.4"));
  });
});

describe("networks and client IP", () => {
  it.each([
    ["203.0.113.57", "203.0.113.0/24"],
    ["::ffff:203.0.113.57", "203.0.113.0/24"],
    ["2001:db8:abcd:12::1", "2001:db8:abcd::/48"],
    ["2001:0db8:0000:0000::1", "2001:db8:0::/48"],
    ["::1", "0:0:0::/48"],
  ])("%s → %s", (ip, net) => {
    expect(networkOf(ip)).toBe(net);
  });
  it("takes the first forwarded address", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "198.51.100.7, 10.0.0.1" }))).toBe("198.51.100.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("vote messages", () => {
  it("maps known codes and falls back safely", () => {
    expect(voteMessage("duplicate")).toMatch(/already voted/);
    expect(voteMessage("something-new")).toMatch(/Something went wrong/);
  });
});
