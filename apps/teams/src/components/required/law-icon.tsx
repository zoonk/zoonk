import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import {
  BlocksIcon,
  BotIcon,
  BriefcaseMedicalIcon,
  Building2Icon,
  CreditCardIcon,
  FileLockIcon,
  FireExtinguisherIcon,
  FishIcon,
  ForkliftIcon,
  GiftIcon,
  HardHatIcon,
  HeadsetIcon,
  HeartPulseIcon,
  LifeBuoyIcon,
  type LucideIcon,
  MonitorIcon,
  RefreshCwIcon,
  ScaleIcon,
  ShieldCheckIcon,
  ShoppingBasketIcon,
  SparklesIcon,
  StoreIcon,
  SyringeIcon,
  UsersIcon,
  UtensilsIcon,
  WarehouseIcon,
} from "lucide-react";

const ICONS: Record<LawCard["subject"], LucideIcon> = {
  aiAtWork: SparklesIcon,
  aiOversight: BotIcon,
  callCenter: HeadsetIcon,
  cardPayments: CreditCardIcon,
  checkout: ShoppingBasketIcon,
  construction: Building2Icon,
  corruption: GiftIcon,
  customerData: FileLockIcon,
  cyberDirectors: ShieldCheckIcon,
  deskWork: MonitorIcon,
  equalTreatment: ScaleIcon,
  fire: FireExtinguisherIcon,
  firstAid: BriefcaseMedicalIcon,
  food: UtensilsIcon,
  forklifts: ForkliftIcon,
  fraud: ScaleIcon,
  harassment: ShieldCheckIcon,
  healthPrivacy: HeartPulseIcon,
  heights: BlocksIcon,
  lgbtiEquality: UsersIcon,
  machines: WarehouseIcon,
  phishing: FishIcon,
  preventiveHealth: SyringeIcon,
  protectiveEquipment: HardHatIcon,
  safetyBasics: HardHatIcon,
  safetyCommittee: LifeBuoyIcon,
  sexualViolence: ShieldCheckIcon,
  shopViolence: StoreIcon,
  workViolence: ShieldCheckIcon,
};

/** A law by its subject, and a rule of the company's own as something that comes around again. */
export function LawIcon({ cardId }: { cardId: string | null }) {
  const card = cardId ? findLawCard(cardId) : null;
  const Icon = card ? ICONS[card.subject] : RefreshCwIcon;
  return <Icon aria-hidden="true" />;
}
