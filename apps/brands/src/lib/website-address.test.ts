import { describe, expect, it } from "vitest";
import { parseWebsiteAddress } from "./website-address";

describe(parseWebsiteAddress, () => {
  it.each([
    ["acme.com", "https://acme.com/"],
    ["  Acme.com ", "https://acme.com/"],
    ["https://www.acme.com/x", "https://www.acme.com/x"],
    ["http://acme.com", "http://acme.com/"],
    ["acme.com:8080/shop", "https://acme.com:8080/shop"],
    ["loja.acme.com.br", "https://loja.acme.com.br/"],
    ["ａｃｍｅ．ｃｏｍ", "https://acme.com/"],
    ["カフェ.jp", "https://xn--hckh0k.jp/"],
  ])("reads the website a company types as %s", (typed, address) => {
    expect(parseWebsiteAddress(typed)).toBe(address);
  });

  it.each([
    "",
    "acme",
    "my shop",
    "my shop.com",
    "ana@acme.com",
    "192.168.0.1",
    "ftp://acme.com",
    "acme..com",
  ])("asks again for %s, which isn't a website", (typed) => {
    expect(parseWebsiteAddress(typed)).toBeNull();
  });
});
