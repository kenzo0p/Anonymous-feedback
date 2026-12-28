import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";

const { create, FakeAPIError } = vi.hoisted(() => {
  class FakeAPIError extends Error {
    status = 401;
    headers = { "openai-organization": "org-secret" };
  }
  return { create: vi.fn(), FakeAPIError };
});

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("openai", () => {
  class OpenAI {
    static APIError = FakeAPIError;
    chat = { completions: { create } };
  }
  return { OpenAI, default: OpenAI };
});

import { getServerSession } from "next-auth";
import { POST } from "@/app/api/suggest-messages/route";

const session = getServerSession as unknown as Mock;

async function* chunks() {
  yield { choices: [{ delta: { content: "One?||" } }] };
  yield { choices: [{ delta: { content: "Two?" } }] };
}

describe("suggest-messages", () => {
  beforeEach(() => {
    create.mockReset();
    create.mockImplementation(async () => chunks());
    session.mockReset();
  });

  it("refuses signed-out callers without calling OpenAI", async () => {
    session.mockResolvedValue(null);
    expect((await POST()).status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("streams suggestions to a signed-in user", async () => {
    session.mockResolvedValue({ user: { _id: "suggest-ok" } });
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("One?||Two?");
    // gpt-4o-mini shuts down on 2027-01-14; newer models refuse max_tokens.
    const request = create.mock.calls[0][0];
    expect(request.model).toBe("gpt-6-luna");
    expect(request).not.toHaveProperty("max_tokens");
  });

  it("limits each user separately and stops calling OpenAI", async () => {
    session.mockResolvedValue({ user: { _id: "suggest-heavy" } });
    for (let i = 0; i < 5; i++) expect((await POST()).status).toBe(200);
    const blocked = await POST();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expect(create).toHaveBeenCalledTimes(5);

    session.mockResolvedValue({ user: { _id: "suggest-other" } });
    expect((await POST()).status).toBe(200);
  });

  it("does not pass OpenAI error details to the browser", async () => {
    session.mockResolvedValue({ user: { _id: "suggest-error" } });
    create.mockRejectedValue(new FakeAPIError("Incorrect API key: sk-abc"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST();
    log.mockRestore();
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain("org-secret");
    expect(text).not.toContain("sk-abc");
  });
});
