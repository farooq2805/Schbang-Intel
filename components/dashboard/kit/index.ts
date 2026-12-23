/**
 * The system kit: one template and one set of parts for every screen.
 * Import by explicit path ("../kit/index" or "../kit/ActionCard"): while the
 * older components/dashboard/kit.tsx exists, "../kit" resolves to that file.
 */
export { ScreenFrame, FrameMetaContext, type ScreenFrameProps } from "./ScreenFrame";
export { StageChip, STAGE_LABEL } from "./StageChip";
export { StateChip, STATE_LABEL } from "./StateChip";
export { KpiRow, KpiTile, type KpiTileProps } from "./KpiRow";
export { ActionCard, WhatToDo, type ActionCardProps } from "./ActionCard";
export { Evidence, EvidenceList, type EvidenceProps } from "./Evidence";
export { MoreDetail, type MoreDetailProps } from "./MoreDetail";
export { JourneyMap, type JourneyMapProps } from "./JourneyMap";
export { EmptyScreen } from "./EmptyScreen";
export { scrollToEvidence } from "./scroll";
