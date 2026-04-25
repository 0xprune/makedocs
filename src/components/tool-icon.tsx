import {
  faBars,
  faFileArrowDown,
  faFilePdf,
  faFileWord,
  faGrip,
  faMoon,
  faObjectGroup,
  faSun,
  faTableCellsLarge,
  faWandSparkles,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

type ToolIconName =
  | "grid"
  | "sheet"
  | "spark"
  | "doc"
  | "pdf"
  | "merge"
  | "vault"
  | "sun"
  | "moon"
  | "menu"
  | "close";

const ICONS = {
  grid: faTableCellsLarge,
  sheet: faGrip,
  spark: faWandSparkles,
  doc: faFileWord,
  pdf: faFilePdf,
  merge: faObjectGroup,
  vault: faFileArrowDown,
  sun: faSun,
  moon: faMoon,
  menu: faBars,
  close: faXmark,
} satisfies Record<ToolIconName, typeof faSun>;

export function ToolIcon({
  name,
  className,
}: {
  name: ToolIconName;
  className?: string;
}) {
  return <FontAwesomeIcon className={className} icon={ICONS[name]} />;
}
