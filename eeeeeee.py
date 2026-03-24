import tkinter as tk


SECTION_ITEMS = [
    {
        "key": "demand_supply",
        "title": "Demand and Supply",
        "description": "Open the demand and supply tools and notes from here.",
    },
    {
        "key": "box_2",
        "title": "Market Structures",
        "description": "Use this box for another economics topic when you are ready.",
    },
    {
        "key": "box_3",
        "title": "Elasticity",
        "description": "Rename this box later by changing its title in SECTION_ITEMS.",
    },
    {
        "key": "box_4",
        "title": "Costs and Revenue",
        "description": "Rename this box later by changing its title in SECTION_ITEMS.",
    },
]


class EconGraphMakerApp:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.sections = SECTION_ITEMS

        self.root.title("Econ Graph Maker")
        self.root.geometry("920x620")
        self.root.minsize(760, 520)
        self.root.configure(bg="#f3efe7")

        self.main_frame = tk.Frame(root, bg="#f3efe7")
        self.main_frame.pack(expand=True, fill="both")

        self.show_home_page()

    def clear_main_frame(self) -> None:
        for child in self.main_frame.winfo_children():
            child.destroy()

    def show_home_page(self) -> None:
        self.clear_main_frame()

        shell = tk.Frame(self.main_frame, bg="#f3efe7", padx=24, pady=24)
        shell.pack(expand=True, fill="both")

        header = tk.Frame(shell, bg="#fffaf2", padx=28, pady=24)
        header.pack(fill="x", pady=(0, 18))

        title = tk.Label(
            header,
            text="Econ Graph Maker",
            font=("Georgia", 24, "bold"),
            bg="#fffaf2",
            fg="#1f2b2e",
        )
        title.pack(anchor="w")

        subtitle = tk.Label(
            header,
            text="Choose a section below. Rename any box later by editing SECTION_ITEMS in app.py.",
            font=("Segoe UI", 11),
            bg="#fffaf2",
            fg="#516266",
        )
        subtitle.pack(anchor="w", pady=(8, 0))

        grid = tk.Frame(shell, bg="#f3efe7")
        grid.pack(expand=True, fill="both")

        columns = 2
        rows = (len(self.sections) + columns - 1) // columns

        for column in range(columns):
            grid.grid_columnconfigure(column, weight=1, uniform="section")
        for row in range(rows):
            grid.grid_rowconfigure(row, weight=1, uniform="section")

        for index, section in enumerate(self.sections):
            row = index // columns
            column = index % columns
            self.create_section_box(grid, section, row, column)

    def create_section_box(
        self,
        parent: tk.Frame,
        section: dict[str, str],
        row: int,
        column: int,
    ) -> None:
        box = tk.Frame(parent, bg="#fffaf2", bd=0, highlightthickness=0, padx=20, pady=20)
        box.grid(row=row, column=column, padx=10, pady=10, sticky="nsew")

        box_title = tk.Label(
            box,
            text=section["title"],
            font=("Georgia", 18, "bold"),
            bg="#fffaf2",
            fg="#1f2b2e",
            wraplength=260,
            justify="left",
        )
        box_title.pack(anchor="w")

        box_description = tk.Label(
            box,
            text=section["description"],
            font=("Segoe UI", 10),
            bg="#fffaf2",
            fg="#516266",
            wraplength=280,
            justify="left",
        )
        box_description.pack(anchor="w", pady=(12, 20))

        open_button = tk.Button(
            box,
            text="Open",
            font=("Segoe UI", 10, "bold"),
            bg="#c56232",
            fg="#ffffff",
            activebackground="#a85027",
            activeforeground="#ffffff",
            relief="flat",
            padx=20,
            pady=10,
            command=lambda current_section=section: self.show_section_page(current_section),
            cursor="hand2",
        )
        open_button.pack(anchor="w")

    def show_section_page(self, section: dict[str, str]) -> None:
        self.clear_main_frame()

        shell = tk.Frame(self.main_frame, bg="#f3efe7", padx=24, pady=24)
        shell.pack(expand=True, fill="both")

        content = tk.Frame(shell, bg="#fffaf2", padx=32, pady=32)
        content.pack(expand=True, fill="both")

        title = tk.Label(
            content,
            text=section["title"],
            font=("Georgia", 24, "bold"),
            bg="#fffaf2",
            fg="#1f2b2e",
        )
        title.pack(anchor="w")

        message = tk.Label(
            content,
            text=section["description"],
            font=("Segoe UI", 11),
            bg="#fffaf2",
            fg="#516266",
            wraplength=720,
            justify="left",
        )
        message.pack(anchor="w", pady=(14, 18))

        placeholder = tk.Label(
            content,
            text="This page is ready for the tools or content for this section.",
            font=("Segoe UI", 11),
            bg="#fffaf2",
            fg="#516266",
        )
        placeholder.pack(anchor="w")

        back_button = tk.Button(
            content,
            text="Back to Home",
            font=("Segoe UI", 10, "bold"),
            bg="#c56232",
            fg="#ffffff",
            activebackground="#a85027",
            activeforeground="#ffffff",
            relief="flat",
            padx=22,
            pady=10,
            command=self.show_home_page,
            cursor="hand2",
        )
        back_button.pack(anchor="w", pady=(24, 0))


def main() -> None:
    root = tk.Tk()
    EconGraphMakerApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()