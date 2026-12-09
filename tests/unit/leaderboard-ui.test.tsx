import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Podium } from "@/modules/leaderboard/components/podium";
import { RankingTable } from "@/modules/leaderboard/components/ranking-table";
import { Movement } from "@/modules/leaderboard/components/movement";

const row = (n: number, rank: number, votes: number | null, prev: number | null = null) => ({
  rank_position: rank,
  previous_rank: prev,
  participant_number: `BRG-00000${n}`,
  full_name: `Person ${n}`,
  avatar_path: null,
  votes,
  weekly: [{ week_number: 1, ...(votes === null ? {} : { votes }) }],
  weeks_entered: 1,
});

describe("Podium", () => {
  it("shows the top three with shared positions for ties, centred winner", () => {
    render(<Podium entries={[row(1, 1, 9), row(2, 2, 5), row(3, 2, 5), row(4, 4, 1)]} />);
    const items = within(screen.getByRole("list", { name: "Top three" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[1]).toHaveTextContent("Person 1");
    expect(items[0]).toHaveTextContent("2nd place");
    expect(items[2]).toHaveTextContent("2nd place");
    expect(screen.queryByText("Person 4")).toBeNull();
  });
  it("omits vote counts when totals are hidden", () => {
    render(<Podium entries={[row(1, 1, null)]} />);
    expect(screen.queryByText(/vote/)).toBeNull();
  });
});

describe("RankingTable", () => {
  it("shows votes only when available and highlights the viewer", () => {
    const { container, rerender } = render(<RankingTable rows={[row(1, 1, 9), row(2, 2, 5)]} mode="overall" totalWeeks={3} highlightNumber="BRG-000002" />);
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(container.querySelector('[class*="bg-brand-yellow/15"]')).toHaveTextContent("Person 2");
    rerender(<RankingTable rows={[row(1, 1, null)]} mode="overall" totalWeeks={3} />);
    expect(screen.queryByText("Votes")).toBeNull();
  });
});

describe("Movement", () => {
  it("describes changes accessibly", () => {
    const { rerender } = render(<Movement current={1} previous={4} />);
    expect(screen.getByText("places up")).toBeInTheDocument();
    rerender(<Movement current={5} previous={2} />);
    expect(screen.getByText("places down")).toBeInTheDocument();
    rerender(<Movement current={3} previous={null} />);
    expect(screen.getByText("No change data yet")).toBeInTheDocument();
  });
});
