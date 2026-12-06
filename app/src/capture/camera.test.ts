import { describe, expect, it } from "vitest";
import { cameraErrorMessage, InsecureContextError } from "./camera";

describe("cameraErrorMessage", () => {
  it("maps NotAllowedError", () => {
    expect(cameraErrorMessage(new DOMException("x", "NotAllowedError"))).toBe(
      "Camera permission was denied. Allow camera access in the browser settings and reload.",
    );
  });
  it("maps NotFoundError and OverconstrainedError", () => {
    for (const n of ["NotFoundError", "OverconstrainedError"]) {
      expect(cameraErrorMessage(new DOMException("x", n))).toBe("No usable front camera was found.");
    }
  });
  it("maps NotReadableError", () => {
    expect(cameraErrorMessage(new DOMException("x", "NotReadableError"))).toBe("The camera is in use by another app.");
  });
  it("maps the insecure-context error", () => {
    expect(cameraErrorMessage(new InsecureContextError())).toBe("The camera needs HTTPS. Open the app over https://.");
  });
  it("falls back to the error message", () => {
    expect(cameraErrorMessage(new Error("x"))).toContain("x");
    expect(cameraErrorMessage("boom")).toContain("boom");
  });
});
