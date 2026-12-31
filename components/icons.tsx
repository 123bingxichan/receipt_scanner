import type { SVGProps } from "react";
import type { ItemCategory } from "@/lib/types";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
  </Svg>
);

export const ScanIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
    <path d="M8 9h8M8 12h8M8 15h5" />
  </Svg>
);

export const BasketIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 9h14l-1.3 9.1a2 2 0 0 1-2 1.9H8.3a2 2 0 0 1-2-1.9L5 9Z" />
    <path d="M9 9l3-5 3 5M3 9h18" />
  </Svg>
);

export const BookIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z" />
    <path d="M5 17a3 3 0 0 1 3-3h11M9 8h6" />
  </Svg>
);

export const ReceiptIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </Svg>
);

export const CameraIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </Svg>
);

export const UploadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </Svg>
);

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const ChevronIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
);

export const RefreshIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" />
  </Svg>
);

export const AlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4 2.8 19.5a1 1 0 0 0 .9 1.5h16.6a1 1 0 0 0 .9-1.5L12 4Z" />
    <path d="M12 10v4M12 17.5v.01" />
  </Svg>
);

export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </Svg>
);

export const BackIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m15 5-7 7 7 7" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V4h6v3M6.5 7l.8 13h9.4l.8-13M10.2 11v5.5M13.8 11v5.5" />
  </Svg>
);

/** One solid shape per category, drawn on a 24 grid. Holes and gaps are cut out with even-odd fill. */
const CATEGORY_SHAPES: Record<ItemCategory, string> = {
  // A leaf, with its vein cut out.
  produce:
    "M21 3c.6 9.8-3.3 16.6-10.6 16.6-1.5 0-2.9-.4-4-1.1L4.2 21 2.8 19.6l2.3-2.5C4.2 15.9 3.7 14.5 3.7 13 3.7 6.3 11 3 21 3ZM7.2 16.7c2.2-3.9 5.3-6.7 9.3-8.5-4.7.9-8.3 3.4-10.6 7.2.3.5.8 1 1.3 1.3Z",
  // A drumstick.
  protein:
    "M14.2 2.5c4.2 0 7.3 3 7.3 7 0 4.3-3.6 7-7.7 7-1.3 0-2.5-.2-3.5-.6l-2.5 2.5c.5 1.5-.4 3.1-2 3.1-1.1 0-1.9-.7-2.1-1.7-1-.2-1.7-1-1.7-2.1 0-1.6 1.6-2.5 3.1-2l2.5-2.5c-.4-1-.6-2.2-.6-3.4 0-4.2 3-7.3 7.2-7.3Z",
  // A milk carton.
  dairy: "M9 2h6v2.5l3.5 4.7V20.5A1.5 1.5 0 0 1 17 22H7a1.5 1.5 0 0 1-1.5-1.5V9.2L9 4.5V2ZM7.5 11v2h9v-2h-9Z",
  // A jar with a label.
  pantry: "M7.5 2h9A1 1 0 0 1 17.5 3v2.5h-11V3a1 1 0 0 1 1-1ZM7 7h10c1.2.8 2 2 2 3.5V20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-9.5C5 9 5.8 7.8 7 7Zm.5 5v5h9v-5h-9Z",
  // A bottle.
  beverage: "M9.7 2h4.6v5.2l1.9 2.6c.5.7.8 1.5.8 2.4V20a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7.8c0-.9.3-1.7.8-2.4l1.9-2.6V2ZM8.7 13.5v4h6.6v-4H8.7Z",
  // A wrapped sweet.
  junk_food: "M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM1.8 7.2l5 2.3a6.7 6.7 0 0 0 0 5l-5 2.3 1.3-4.8-1.3-4.8Zm20.4 0L20.9 12l1.3 4.8-5-2.3a6.7 6.7 0 0 0 0-5l5-2.3Z",
  // A spray bottle.
  household: "M7 2h7.5c1.7 0 3 .8 3.7 2.2L19 6h-3.5v2.5H10V6H7V2ZM3 2.6h2v2.8H3V2.6ZM10 10h5.5l2.2 3.2c.5.7.8 1.5.8 2.4V20a2 2 0 0 1-2 2H9.3a2 2 0 0 1-2-2v-4.5c0-1 .3-1.9.8-2.6L10 10Z",
  // A price tag.
  other: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7.3c.4 0 .8.2 1.1.4l8 8a1.6 1.6 0 0 1 0 2.3l-7.2 7.2a1.6 1.6 0 0 1-2.3 0l-8-8A1.5 1.5 0 0 1 3 11.8V4.5ZM7.5 9.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z"
};

/** A category's shape in its color. Always shown beside the category's name. */
export function CategoryIcon({ category, size = 18 }: { category: ItemCategory; size?: number }) {
  return (
    <svg className="cat-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ color: `var(--cat-${category})` }}>
      <path fill="currentColor" fillRule="evenodd" d={CATEGORY_SHAPES[category]} />
    </svg>
  );
}
