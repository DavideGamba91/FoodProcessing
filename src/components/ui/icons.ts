/**
 * The ONLY file permitted to import from "lucide-react".
 *
 * Importing the barrel elsewhere risks pulling the full icon set (~1.4MB)
 * when tree-shaking fails, against a 120KB first-load budget (SDD NFR:
 * <=3s initial load on a simulated 3G connection). Enforced by
 * tests/icons.test.ts, which walks src/ and fails on any other importer.
 *
 * Names are semantic, not visual: swapping the underlying glyph should not
 * require touching every consumer.
 */
export {
  Tags as IconPriceList,
  Users as IconCustomers,
  ShoppingCart as IconSales,
  Package as IconStock,
  Receipt as IconExpenses,
  TrendingUp as IconStatistics,
  ScrollText as IconAuditLog,
  UserCog as IconUsers,
  AlertTriangle as IconBlock,
  AlertCircle as IconWarn,
  CheckCircle2 as IconSuccess,
  Info as IconInfo,
  Menu as IconMenu,
  X as IconClose,
} from "lucide-react";
