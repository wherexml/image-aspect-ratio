import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async importOriginal => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children?: ReactNode; className?: string }) =>
      createElement("a", { href: to, className }, children),
    useLocation: () => ({ pathname: "/" }),
    useRouterState: () => ({ location: { pathname: "/" } }),
  };
});

const copyMock = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/v2-clipboard", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/v2-clipboard")>();
  return { ...actual, copyTextSafe: copyMock };
});

import { GuideRatioCalculator } from "@/components/v3/GuideRatioCalculator";
import { FULL_HD_SCALE_ROWS } from "@/lib/sixteen-nine-specs";
import { TWENTY_ONE_NINE_QUICK_SIZES } from "@/lib/ultrawide-specs";
import { Route as SixteenNineRoute } from "@/routes/16-9-aspect-ratio-calculator";
import { Route as UltrawideRoute } from "@/routes/ultrawide-aspect-ratio-calculator";
import { Route as GuideRoute } from "@/routes/what-is-aspect-ratio";

describe("Track A SEO content upgrades", () => {
  it("derives exact 16:9 1920×1080 scaled equivalents and renders copyable section", async () => {
    expect(FULL_HD_SCALE_ROWS).toHaveLength(5);
    const fullHd = FULL_HD_SCALE_ROWS.find(r => r.width === 1920 && r.height === 1080);
    expect(fullHd).toMatchObject({
      scaleLabel: "1×",
      resolution: "1920 × 1080",
      megapixels: "2.07 MP",
      print300DpiIn: "6.40 × 3.60 in",
    });

    const Page = SixteenNineRoute.options.component!;
    render(createElement(Page));

    const section = screen.getByTestId("full-hd-1920x1080-section");
    expect(section.textContent).toContain("1920 × 1080 aspect ratio (Full HD 1080p)");
    expect(section.textContent).toContain("2,073,600 px");
    expect(section.textContent).toContain("6.40 × 3.60 in");
    expect(section.querySelector('a[href="/video-aspect-ratio"]')).not.toBeNull();

    const copyBtn = screen.getByRole("button", { name: "Copy 1920 × 1080" });
    fireEvent.click(copyBtn);
    await waitFor(() => expect(copyMock).toHaveBeenCalledWith("1920 × 1080"));
  });

  it("leads /ultrawide with 21:9 Aspect Ratio and renders copyable 21:9 quick table", async () => {
    expect(TWENTY_ONE_NINE_QUICK_SIZES).toHaveLength(8);
    const strict1080 = TWENTY_ONE_NINE_QUICK_SIZES.find(r => r.width === 2520 && r.height === 1080);
    const uwqhd = TWENTY_ONE_NINE_QUICK_SIZES.find(r => r.width === 3440 && r.height === 1440);
    expect(strict1080).toMatchObject({ exactRatio: "7:3", decimalRatio: "2.33:1" });
    expect(uwqhd).toMatchObject({ exactRatio: "43:18", decimalRatio: "2.39:1" });

    const Page = UltrawideRoute.options.component!;
    render(createElement(Page));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("21:9 Aspect Ratio");
    const tableSection = screen.getByTestId("twenty-one-nine-quick-table");
    expect(tableSection.textContent).toContain("2560 × 1080");
    expect(tableSection.textContent).toContain("3440 × 1440");
    expect(tableSection.textContent).toContain("5120 × 2160");
    expect(tableSection.querySelector('a[href="/video-aspect-ratio"]')).not.toBeNull();

    const copyBtn = screen.getByRole("button", { name: "Copy 3440 × 1440" });
    fireEvent.click(copyBtn);
    await waitFor(() => expect(copyMock).toHaveBeenCalledWith("3440 × 1440"));
  });

  it("renders worked examples, inline calculator, and core internal links on /what-is-aspect-ratio", () => {
    const Page = GuideRoute.options.component!;
    const { container } = render(createElement(Page));

    const examples = screen.getByTestId("guide-worked-examples");
    expect(examples.querySelectorAll("li")).toHaveLength(3);
    expect(examples.textContent).toContain("1920 × 1080 px");
    expect(examples.textContent).toContain("1080 × 1350 px");
    expect(examples.textContent).toContain("4032 × 3024 px");

    expect(screen.getByTestId("guide-inline-calculator")).toBeTruthy();
    expect(container.querySelector('#common-ratios a[href="/16-9-aspect-ratio-calculator"]')).not.toBeNull();
    expect(container.querySelector('#common-ratios a[href="/ultrawide-aspect-ratio-calculator"]')).not.toBeNull();
    expect(container.querySelector('#common-ratios a[href="/video-aspect-ratio"]')).not.toBeNull();
  });

  it("computes live GCD ratios and solves fractional sizes inside GuideRatioCalculator", async () => {
    const { container } = render(<GuideRatioCalculator />);
    const output = () => container.querySelector(".ratio-guide-calc-output")!.textContent ?? "";

    expect(output()).toContain("16:9");
    expect(output()).toContain("GCD(1,920, 1,080) = 120");

    fireEvent.click(screen.getByRole("button", { name: /1080 × 1350/i }));
    expect(output()).toContain("4:5");
    expect(output()).toContain("GCD(1,080, 1,350) = 270");

    const wInput = screen.getByLabelText("Image width in pixels");
    const hInput = screen.getByLabelText("Image height in pixels");
    fireEvent.change(wInput, { target: { value: "1440" } });
    fireEvent.change(hInput, { target: { value: "900" } });
    expect(output()).toContain("8:5");
    expect(output()).toContain("GCD(1,440, 900) = 180");

    fireEvent.click(screen.getByRole("tab", { name: "Solve size" }));
    const knownInput = screen.getByLabelText("Known dimension in pixels");
    fireEvent.change(knownInput, { target: { value: "1000" } });
    expect(output()).toContain("563 px");
    expect(output()).toContain("Rounded (exact 562.5)");

    fireEvent.click(screen.getByRole("button", { name: /Copy size/i }));
    await waitFor(() => expect(copyMock).toHaveBeenCalledWith("1000 × 563"));
  });
});
