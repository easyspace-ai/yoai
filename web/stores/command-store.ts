import { create } from "zustand";

interface CommandState {
  open: boolean;
  toggle: () => void;
  setOpen: (open: boolean) => void;
}

export const useCommandStore = create<CommandState>((set) => ({
  open: false,
  toggle: () => set((s) => ({ open: !s.open })),
  setOpen: (open) => set({ open }),
}));
