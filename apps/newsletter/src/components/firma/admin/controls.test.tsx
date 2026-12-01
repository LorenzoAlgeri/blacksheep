import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { SearchPill } from "./SearchPill";
import { FilterMenu } from "./FilterMenu";
import { SelectionBar } from "./SelectionBar";

afterEach(cleanup);

function ControlledSearch({ results = 3 }: { results?: number }) {
  const [value, setValue] = useState("");
  return (
    <SearchPill
      label="Cerca iscritti"
      placeholder="Email, nome, telefono, IG"
      value={value}
      onChange={setValue}
      resultCount={results}
    />
  );
}

describe("SearchPill (B16)", () => {
  it("is a labelled search box that widens on focus", () => {
    const { container } = render(<ControlledSearch />);
    const input = screen.getByRole("searchbox", { name: "Cerca iscritti" });
    const pill = container.querySelector("[data-search-pill]");
    expect(pill).toHaveAttribute("data-expanded", "false");
    fireEvent.focus(input);
    expect(pill).toHaveAttribute("data-expanded", "true");
  });

  it("announces the number of results only while there is a query", () => {
    render(<ControlledSearch results={2} />);
    expect(screen.queryByText(/risultati/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "luca" } });
    expect(screen.getByText("2 risultati")).toBeInTheDocument();
  });

  it("uses the singular for one result", () => {
    render(<ControlledSearch results={1} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "luca" } });
    expect(screen.getByText("1 risultato")).toBeInTheDocument();
  });

  it("Esc clears the query", () => {
    render(<ControlledSearch />);
    const input = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "luca" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("");
  });
});

const OPTIONS = [
  { value: "confirmed", label: "Confermati" },
  { value: "pending", label: "In attesa" },
];

describe("FilterMenu (B13)", () => {
  it("opens a menu of radio items from the filter button", () => {
    render(<FilterMenu label="Stato" options={OPTIONS} value="" onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Filtra per stato/i }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
  });

  it("selecting an option calls onChange and closes the menu", () => {
    const onChange = vi.fn();
    render(<FilterMenu label="Stato" options={OPTIONS} value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Filtra per stato/i }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "In attesa" }));
    expect(onChange).toHaveBeenCalledWith("pending");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("keeps the active filter visible as a chip that the X removes", () => {
    const onChange = vi.fn();
    render(<FilterMenu label="Stato" options={OPTIONS} value="confirmed" onChange={onChange} />);
    expect(screen.getByText("Stato: Confermati")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Togli filtro Stato: Confermati" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("Esc closes the menu and returns focus to the button", () => {
    render(<FilterMenu label="Stato" options={OPTIONS} value="" onChange={() => {}} />);
    const button = screen.getByRole("button", { name: /Filtra per stato/i });
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });
});

describe("SelectionBar (B4)", () => {
  it("renders nothing with an empty selection", () => {
    const { container } = render(<SelectionBar count={0} onSend={() => {}} onClear={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows how many are selected and sends to them", () => {
    const onSend = vi.fn();
    render(<SelectionBar count={3} onSend={onSend} onClear={() => {}} />);
    expect(screen.getByRole("toolbar", { name: /selezione/i })).toBeInTheDocument();
    expect(screen.getByText("selezionati")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Invia ai selezionati (3)" }));
    expect(onSend).toHaveBeenCalled();
  });

  it("clears the selection", () => {
    const onClear = vi.fn();
    render(<SelectionBar count={2} onSend={() => {}} onClear={onClear} />);
    fireEvent.click(screen.getByRole("button", { name: "Deseleziona" }));
    expect(onClear).toHaveBeenCalled();
  });

  it("disables sending while a send is running", () => {
    render(<SelectionBar count={2} sending onSend={() => {}} onClear={() => {}} />);
    expect(screen.getByRole("button", { name: /Invio in corso/ })).toBeDisabled();
  });
});
