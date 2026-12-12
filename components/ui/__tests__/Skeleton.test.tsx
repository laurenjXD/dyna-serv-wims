// @vitest-environment jsdom

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Skeleton, SkeletonCard, SkeletonTable } from "../Skeleton";

describe("Skeleton surface contrast", () => {
  it("uses a visible light token on floor surfaces", () => {
    const { container } = render(<Skeleton surface="floor" />);
    const skeleton = container.firstElementChild as HTMLElement;
    expect(skeleton.className).toContain("bg-surface-light-grey");
    expect(skeleton.className).not.toContain("bg-white/10");
  });

  it("keeps the office skeleton palette unchanged", () => {
    const { container } = render(<Skeleton />);
    expect((container.firstElementChild as HTMLElement).className).toContain("bg-slate-200/80");
  });

  it("keeps floor cards and tables visible on light surfaces", () => {
    const { container } = render(
      <>
        <SkeletonCard surface="floor" />
        <SkeletonTable surface="floor" rows={1} cols={1} />
      </>,
    );
    expect(container.innerHTML).toContain("bg-surface-light-grey");
    expect(container.innerHTML).not.toContain("bg-white/10");
    expect(container.innerHTML).not.toContain("border-white/20");
  });
});
