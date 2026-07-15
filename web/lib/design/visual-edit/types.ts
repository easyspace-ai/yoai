export interface SourceLocation {
  file: string;
  line: number;
  col: number;
}

export interface SelectedElement {
  tagName: string;
  className: string;
  textContent: string;
  selector: string;
  boundingRect: ElementRect;
  computedStyles: ComputedElementStyles;
  isTextElement: boolean;
  isIconElement: boolean;
  hasChildren: boolean;
  childCount: number;
  sourceLocation: SourceLocation | null;
  isCompositeText?: boolean;
  canDirectSaveText?: boolean;
}

export interface ElementRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

export interface ComputedElementStyles {
  color: string;
  backgroundColor: string;
  fontSize: string;
  fontWeight: string;
  fontStyle: string;
  textAlign: string;
  letterSpacing: string;
  lineHeight: string;
  marginTop: string;
  marginRight: string;
  marginBottom: string;
  marginLeft: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  width: string;
  height: string;
  borderWidth: string;
  borderColor: string;
  borderStyle: string;
  borderRadius: string;
  display: string;
  flexDirection: string;
  alignItems: string;
  justifyContent: string;
  gap: string;
}

export type VisualEditMode = "idle" | "selecting" | "editing";

export type BridgeToParentMessage =
  | { type: "visual-edit:ready" }
  | { type: "visual-edit:element-selected"; element: SelectedElement }
  | { type: "visual-edit:panel-selected"; panelId: string }
  | { type: "visual-edit:element-deselected" }
  | { type: "visual-edit:parent-selected"; element: SelectedElement };

export interface PendingChange {
  property: string;
  value: string;
}

export interface DirectSaveResult {
  success: boolean;
  file: string;
  applied: Array<{ type: string; property?: string; success: boolean; reason?: string }>;
  failedCount: number;
}
