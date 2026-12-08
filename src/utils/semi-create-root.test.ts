import { describe, expect, it, vi } from "vitest";

const { fakeCreateRoot, semiGlobalMock } = vi.hoisted(() => ({
  fakeCreateRoot: vi.fn(() => ({ render: vi.fn(), unmount: vi.fn() })),
  semiGlobalMock: { config: {} as Record<string, unknown> },
}));

vi.mock("react-dom/client", () => ({ createRoot: fakeCreateRoot }));
vi.mock("@douyinfe/semi-ui-19", () => ({ semiGlobal: semiGlobalMock }));

import { injectSemiCreateRoot } from "./semi-create-root";

describe("injectSemiCreateRoot", () => {
  it("把 react-dom/client 的 createRoot 注入到 semiGlobal.config", () => {
    semiGlobalMock.config = {};
    injectSemiCreateRoot();

    expect(semiGlobalMock.config.createRoot).toBe(fakeCreateRoot);
  });
});