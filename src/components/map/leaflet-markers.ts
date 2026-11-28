import L from "leaflet";
import { CLOSED_PIN_HEX, PIN_CATEGORY_META, type PinCategory } from "@/lib/formatters";

const ICON_PATHS: Record<PinCategory | "closed", string> = {
  smart_dropbox:
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3"/>',
  bank_sampah:
    '<path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5"/><path d="M11 19h8.2a1.8 1.8 0 0 0 1.55-.89 1.78 1.78 0 0 0 0-1.78l-1.22-2.11"/><path d="m14 16-3 3 3 3"/><path d="M8.293 13.596 7.196 9.5 3.1 10.598"/><path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843"/><path d="m13.378 9.633 4.096 1.098 1.097-4.096"/>',
  mitra_kafe:
    '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  depo_pemkot:
    '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  event_temp:
    '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
  wild_hotspot:
    '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  closed:
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
};

export function createJogGingPinIcon(
  category: string,
  isOpen: boolean,
  isSelected = false,
): L.DivIcon {
  const safeCat: PinCategory =
    category in PIN_CATEGORY_META ? (category as PinCategory) : "bank_sampah";
  const color = isOpen || safeCat === "wild_hotspot" ? PIN_CATEGORY_META[safeCat].hex : CLOSED_PIN_HEX;
  const pathKey: PinCategory | "closed" = isOpen || safeCat === "wild_hotspot" ? safeCat : "closed";
  const size = isSelected ? 40 : 34;

  const badgeHtml =
    safeCat === "wild_hotspot"
      ? `<span style="position:absolute;top:-6px;right:-8px;background:#EF4444;color:#fff;font-size:9px;font-weight:800;padding:1px 4px;border-radius:6px;border:1.5px solid #fff;line-height:1.1;">1,5x</span>`
      : safeCat === "smart_dropbox"
        ? `<span style="position:absolute;top:-6px;right:-8px;background:#0D9488;color:#fff;font-size:8px;font-weight:800;padding:1px 4px;border-radius:6px;border:1.5px solid #fff;line-height:1.1;">IoT</span>`
        : "";

  const html = `
    <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      <div style="width:${size}px;height:${size}px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2.5px solid #FFFFFF;box-shadow:0 3px 8px rgba(15,23,42,0.22);display:flex;align-items:center;justify-content:center;">
        <svg viewBox="0 0 24 24" width="${Math.round(size * 0.48)}" height="${Math.round(size * 0.48)}" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(45deg);">
          ${ICON_PATHS[pathKey]}
        </svg>
      </div>
      ${badgeHtml}
    </div>
  `;

  return L.divIcon({
    className: "jogging-marker-wrapper",
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
}

export function createUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: "jogging-marker-wrapper",
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0EA5E9;border:3px solid #FFFFFF;box-shadow:0 0 0 4px rgba(14,165,233,0.25);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}
