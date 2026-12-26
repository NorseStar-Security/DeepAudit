import { beforeEach, describe, expect, it } from "vitest";
import i18n from "@/i18n";
import {
  extractApiErrorMessage,
  extractResponseDetail,
  isBackendUnavailableError,
  isCanceledRequestError,
} from "../apiError";

describe("apiError utilities", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en-US");
  });

  it("extracts FastAPI 422 validation detail array and strips Pydantic 'Value error, ' prefix", () => {
    const error = Object.assign(new Error("Request failed with status code 422"), {
      isAxiosError: true,
      response: {
        status: 422,
        data: {
          detail: [
            {
              type: "value_error",
              loc: ["body", "llmConfig", "llmBaseUrl"],
              msg: "Value error, 模型服务地址未获部署者授权：默认仅允许 HTTPS",
            },
          ],
        },
      },
    });
    expect(extractApiErrorMessage(error, "fallback")).toBe(
      "模型服务地址未获部署者授权：默认仅允许 HTTPS"
    );
  });

  it("detects 502/503/504 gateway errors and network failures as backend unavailable", () => {
    const badGateway = Object.assign(new Error("Request failed with status code 502"), {
      isAxiosError: true,
      response: {
        status: 502,
        data: "<html><body>502 Bad Gateway</body></html>",
      },
    });
    expect(isBackendUnavailableError(badGateway)).toBe(true);
    expect(extractApiErrorMessage(badGateway, "fallback")).toContain("HTTP 502");
    expect(extractApiErrorMessage(badGateway, "fallback")).toContain("docker compose logs");

    const networkError = Object.assign(new Error("Network Error"), {
      isAxiosError: true,
      code: "ERR_NETWORK",
    });
    expect(isBackendUnavailableError(networkError)).toBe(true);
    expect(extractApiErrorMessage(networkError, "fallback")).toContain("docker compose logs");
  });

  it("does not misclassify canceled requests or normal 400 JSON errors as backend unavailable", () => {
    expect(isCanceledRequestError({ code: "ERR_CANCELED" })).toBe(true);
    expect(isBackendUnavailableError({ code: "ERR_CANCELED", isAxiosError: true })).toBe(false);

    const badCredentials = {
      isAxiosError: true,
      response: { status: 400, data: { detail: "邮箱或密码错误" } },
    };
    expect(isBackendUnavailableError(badCredentials)).toBe(false);
    expect(extractApiErrorMessage(badCredentials, "fallback")).toBe("邮箱或密码错误");
    expect(extractResponseDetail({ detail: { message: "bad input" } })).toBe("bad input");
  });
});
