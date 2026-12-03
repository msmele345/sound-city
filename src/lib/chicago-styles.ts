import type { TasteStyle } from "./recommendations";
import { canonicalTechnoSubGenres } from "./style-normalization";

// The known Chicago style list. Public taste controls and admin style pickers
// both read it, so it stays outside the personalization hook.
export const chicagoStyleOptions: readonly TasteStyle[] = [
  "house",
  "techno",
  "acid",
  "melodic house",
  "deep house",
  ...canonicalTechnoSubGenres,
];
