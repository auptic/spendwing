import { createContext } from "react";
export const Access = createContext<{
  signedIn: boolean;
  login?: () => void;
  logout?: () => void;
}>({ signedIn: false });
