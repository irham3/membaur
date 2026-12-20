import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { parseUnits } from "viem";
import { describe, expect, it } from "vitest";
import { checkOrder, CONTRACTS, requestSignature } from "../src/lib/hinkal.ts";

const RECIPIENT = "0x000000000000000000000000000000000000dEaD";
const payments = [{ address: RECIPIENT, amount: 5 } as const];
const order = (to: string, amountIn: string) => ({
  orderId: "1",
  approvalAddress: CONTRACTS[0] as string,
  amountIn,
  fee: "0",
  txData: { to, data: "0x", value: "0" },
});

describe("hinkal client", () => {
  it("accepts a published contract and refuses strangers or inflated deposits", () => {
    const hinkal = CONTRACTS[0] as string;
    expect(checkOrder(order(hinkal, parseUnits("5.1", 18).toString()), payments).orderId).toBe("1");
    expect(() => checkOrder(order(RECIPIENT, parseUnits("5", 18).toString()), payments)).toThrow(/contract/);
    expect(() => checkOrder(order(hinkal, parseUnits("50", 18).toString()), payments)).toThrow(/amount/);
  });

  it("signs sha256 of the payload as a compact secp256k1 signature, as the docs require", () => {
    const secretKey = secp256k1.utils.randomSecretKey();
    const signature = hexToBytes(requestSignature("POST /private-send\n{}", secretKey));
    const digest = sha256(utf8ToBytes("POST /private-send\n{}"));
    expect(secp256k1.verify(signature, digest, secp256k1.getPublicKey(secretKey), { prehash: false })).toBe(true);
  });
});
