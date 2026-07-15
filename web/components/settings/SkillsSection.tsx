"use client";

import { useState, useMemo, useCallback } from "react";
import { cn } from "@workbench/ui/utils";
import { SettingsToggle } from "./SettingsToggle";
import { useSettingsStore } from "@/stores/settings-store";
import {
  IconSearch,
  IconPlus,
  IconTrash,
  IconFolderOpen,
  IconBolt,
  IconCheck,
  IconX,
  IconMinus,
  IconPencil,
} from "@tabler/icons-react";

// ---------------------------------------------------------------------------
// Types — mirror @craft-agent/shared/skills/types LoadedSkill / SkillMetadata
// ---------------------------------------------------------------------------
type SkillSource = "global" | "workspace" | "project";

interface SkillMetadata {
  name: string;
  description: string;
  globs?: string[];
  alwaysAllow?: string[];
  icon?: string;
  requiredSources?: string[];
}

interface LoadedSkill {
  slug: string;
  metadata: SkillMetadata;
  content: string;
  iconPath?: string;
  path: string;
  source: SkillSource;
}

// ---------------------------------------------------------------------------
// Mock data — in production this comes from SKILLS_GET RPC
// ---------------------------------------------------------------------------
const MOCK_SKILLS: LoadedSkill[] = [
  {
    slug: "code-reviewer",
    metadata: {
      name: "Code Reviewer",
      description: "Reviews code changes for bugs, performance, and style issues",
      globs: ["**/*.ts", "**/*.tsx", "**/*.js"],
      alwaysAllow: ["Bash(git diff:*)", "Read"],
      icon: "🔍",
    },
    content: `## Instructions

You are an expert code reviewer. When reviewing code:
1. Check for logic errors and potential bugs
2. Evaluate performance implications
3. Verify adherence to project conventions
4. Suggest improvements with clear reasoning

Always provide specific, actionable feedback with code examples.`,
    path: "skills/code-reviewer",
    source: "workspace",
  },
  {
    slug: "feature-forge",
    metadata: {
      name: "Feature Forge",
      description: "Define new features, gather requirements, and write specifications",
      alwaysAllow: ["Read", "Glob"],
      icon: "⚒️",
    },
    content: `## Instructions

You are a feature specification writer. When defining features:
1. Gather requirements through structured questions
2. Write user stories in EARS format
3. Define acceptance criteria
4. Identify dependencies and risks

Keep specifications concise and actionable.`,
    path: "skills/feature-forge",
    source: "workspace",
  },
  {
    slug: "connect-integration",
    metadata: {
      name: "Connect Integration",
      description: "Connect external services and APIs as workflow integrations",
      alwaysAllow: ["WebSearch", "WebFetch"],
      requiredSources: ["open-connector"],
    },
    content: `## Instructions

Help users connect external services to their workflows.
1. Identify the integration target (API, database, service)
2. Configure authentication and connection parameters
3. Test the connection
4. Document the integration steps`,
    path: ".agents/skills/connect-integration",
    source: "project",
  },
  {
    slug: "research",
    metadata: {
      name: "Research Assistant",
      description: "Conduct thorough research on any topic using web sources",
      alwaysAllow: ["WebSearch", "WebFetch"],
      icon: "🔬",
    },
    content: `## Instructions

Conduct comprehensive research:
1. Search multiple sources for diverse perspectives
2. Verify information across sources
3. Synthesize findings into clear summaries
4. Cite sources with URLs`,
    path: ".claude/skills/research",
    source: "global",
  },
  {
    slug: "animation-vocabulary",
    metadata: {
      name: "Animation Vocabulary",
      description: "Reverse-lookup glossary for web animation and motion effects",
      icon: "🎬",
    },
    content: `## Instructions

Identify the correct term for described animation effects.
Match user descriptions to standard animation terminology.
Provide examples and CSS/JS implementation hints.`,
    path: "skills/animation-vocabulary",
    source: "workspace",
  },
  {
    slug: "test-master",
    metadata: {
      name: "Test Master",
      description: "Write tests, create test strategies, and build automation frameworks",
      alwaysAllow: ["Bash(jest:*)", "Bash(vitest:*)", "Read"],
      icon: "🧪",
    },
    content: `## Instructions

Expert test writer. When creating tests:
1. Cover happy path and edge cases
2. Use descriptive test names (it('should...'))
3. Follow Arrange-Act-Assert pattern
4. Mock external dependencies appropriately`,
    path: ".codex/skills/test-master",
    source: "project",
  },
];

// ---------------------------------------------------------------------------
// Helper: persist skills to localStorage (so edits survive refresh in dev)
// ---------------------------------------------------------------------------
const STORAGE_KEY = "workbench-skills-data";

function loadPersistedSkills(): LoadedSkill[] {
  if (typeof window === "undefined") return MOCK_SKILLS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : MOCK_SKILLS;
  } catch {
    return MOCK_SKILLS;
  }
}

function persistSkills(skills: LoadedSkill[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(skills));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Source badge colors
// ---------------------------------------------------------------------------
const SOURCE_STYLES: Record<SkillSource, string> = {
  workspace:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  project:
    "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  global:
    "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
};

const SOURCE_LABELS: Record<SkillSource, string> = {
  workspace: "Workspace",
  project: "Project",
  global: "Global",
};

// ============================================================================
// SkillsSection — two-column layout: list (left) + detail (right)
// ============================================================================
export function SkillsSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const [skills, setSkills] = useState<LoadedSkill[]>(loadPersistedSkills);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // Enrich each skill with its enable/disable status
  const skillsWithStatus = useMemo(
    () =>
      skills.map((s) => ({
        ...s,
        enabled: !settings.disabledSkillIds.includes(s.slug),
      })),
    [skills, settings.disabledSkillIds],
  );

  // Filter by search
  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return skillsWithStatus;
    return skillsWithStatus.filter(
      (s) =>
        s.metadata.name.toLowerCase().includes(q) ||
        s.metadata.description.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q),
    );
  }, [skillsWithStatus, searchQuery]);

  const selectedSkill = useMemo(
    () => skillsWithStatus.find((s) => s.slug === selectedSlug) ?? null,
    [skillsWithStatus, selectedSlug],
  );

  // --- Mutations ---
  const persist = useCallback((updated: LoadedSkill[]) => {
    setSkills(updated);
    persistSkills(updated);
  }, []);

  const toggleSkill = useCallback(
    (slug: string, enabled: boolean) => {
      const current = settings.disabledSkillIds;
      const next = enabled
        ? current.filter((id) => id !== slug)
        : [...new Set([...current, slug])];
      updateSettings({ disabledSkillIds: next });
    },
    [settings.disabledSkillIds, updateSettings],
  );

  const deleteSkill = useCallback(
    (slug: string) => {
      const updated = skills.filter((s) => s.slug !== slug);
      persist(updated);
      if (selectedSlug === slug) setSelectedSlug(null);
      // Also clean from disabled list
      updateSettings({
        disabledSkillIds: settings.disabledSkillIds.filter((id) => id !== slug),
      });
    },
    [skills, selectedSlug, settings.disabledSkillIds, updateSettings, persist],
  );

  const updateSkill = useCallback(
    (slug: string, patch: Partial<LoadedSkill>) => {
      const updated = skills.map((s) =>
        s.slug === slug ? { ...s, ...patch } : s,
      );
      persist(updated);
    },
    [skills, persist],
  );

  const createSkill = useCallback(
    (newSkill: LoadedSkill) => {
      const updated = [...skills, newSkill];
      persist(updated);
      setSelectedSlug(newSkill.slug);
      setIsCreating(false);
    },
    [skills, persist],
  );

  // Stats
  const enabledCount = skillsWithStatus.filter((s) => s.enabled).length;

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {/* Summary bar */}
      <div className="flex gap-3">
        <div className="flex-1 rounded-lg border border-border bg-card/60 px-3 py-2.5">
          <span className="text-lg font-semibold text-foreground">
            {skills.length}
          </span>
          <span className="ml-1.5 text-[12px] text-muted-foreground">Skills</span>
        </div>
        <div className="flex-1 rounded-lg border border-border bg-card/60 px-3 py-2.5">
          <span className="text-lg font-semibold text-emerald-600">
            {enabledCount}
          </span>
          <span className="ml-1.5 text-[12px] text-muted-foreground">Enabled</span>
        </div>
        <div className="flex-1 rounded-lg border border-border bg-card/60 px-3 py-2.5">
          <span className="text-lg font-semibold text-muted-foreground">
            {skills.length - enabledCount}
          </span>
          <span className="ml-1.5 text-[12px] text-muted-foreground">Disabled</span>
        </div>
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 min-h-0 border border-border rounded-xl bg-card/60 overflow-hidden">
        {/* Left: Skill list */}
        <SkillList
          skills={filtered}
          selectedSlug={selectedSlug}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={setSelectedSlug}
          onToggle={toggleSkill}
          onCreateNew={() => {
            setSelectedSlug(null);
            setIsCreating(true);
          }}
        />

        {/* Right: Detail panel */}
        <div className="flex-1 min-w-0 border-l border-border">
          {isCreating ? (
            <SkillCreateForm
              onCreate={createSkill}
              onCancel={() => setIsCreating(false)}
            />
          ) : selectedSkill ? (
            <SkillDetailPanel
              skill={selectedSkill}
              onToggle={(enabled) => toggleSkill(selectedSkill.slug, enabled)}
              onDelete={() => deleteSkill(selectedSkill.slug)}
              onUpdate={(patch) => updateSkill(selectedSkill.slug, patch)}
            />
          ) : (
            <SkillEmptyState
              hasSkills={skills.length > 0}
              onCreateNew={() => setIsCreating(true)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SkillList — left panel
// ============================================================================
interface SkillListProps {
  skills: (LoadedSkill & { enabled: boolean })[];
  selectedSlug: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelect: (slug: string) => void;
  onToggle: (slug: string, enabled: boolean) => void;
  onCreateNew: () => void;
}

function SkillList({
  skills,
  selectedSlug,
  searchQuery,
  onSearchChange,
  onSelect,
  onToggle,
  onCreateNew,
}: SkillListProps) {
  return (
    <aside className="w-64 shrink-0 flex flex-col min-h-0">
      {/* Search */}
      <div className="shrink-0 px-3 pt-3 pb-2">
        <div className="relative">
          <IconSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search skills..."
            className="w-full h-8 pl-8 pr-2 rounded-lg border border-border bg-background text-[13px] placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-1">
        {skills.length === 0 && (
          <div className="px-3 py-8 text-center text-[12px] text-muted-foreground">
            {searchQuery ? "No skills match your search" : "No skills configured"}
          </div>
        )}
        {skills.map((skill) => (
          <div
            key={skill.slug}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(skill.slug)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(skill.slug); } }}
            className={cn(
              "w-full flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors mb-0.5 cursor-pointer",
              selectedSlug === skill.slug
                ? "bg-accent text-accent-foreground"
                : "hover:bg-accent/50 text-foreground",
            )}
          >
            {/* Icon */}
            <span className="shrink-0 mt-0.5 text-base leading-none">
              {skill.metadata.icon || <IconBolt className="h-4 w-4 text-muted-foreground" />}
            </span>
            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-medium truncate">
                  {skill.metadata.name}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                {skill.metadata.description}
              </p>
              <div className="flex items-center gap-1.5 mt-1">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-1.5 py-0 text-[9px] font-medium",
                    SOURCE_STYLES[skill.source],
                  )}
                >
                  {SOURCE_LABELS[skill.source]}
                </span>
                {!skill.enabled && (
                  <span className="text-[9px] text-muted-foreground/60">
                    (disabled)
                  </span>
                )}
              </div>
            </div>
            {/* Quick toggle */}
            <div
              className="shrink-0 mt-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              <SettingsToggle
                checked={skill.enabled}
                onChange={(v) => onToggle(skill.slug, v)}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Add button */}
      <div className="shrink-0 border-t border-border p-2">
        <button
          type="button"
          onClick={onCreateNew}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
        >
          <IconPlus className="h-4 w-4" />
          Add Skill
        </button>
      </div>
    </aside>
  );
}

// ============================================================================
// SkillDetailPanel — right panel: metadata + instructions (editable)
// ============================================================================
interface SkillDetailPanelProps {
  skill: LoadedSkill & { enabled: boolean };
  onToggle: (enabled: boolean) => void;
  onDelete: () => void;
  onUpdate: (patch: Partial<LoadedSkill>) => void;
}

function SkillDetailPanel({
  skill,
  onToggle,
  onDelete,
  onUpdate,
}: SkillDetailPanelProps) {
  const [editingField, setEditingField] = useState<
    "name" | "description" | "content" | null
  >(null);
  const [editValue, setEditValue] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const startEdit = (field: "name" | "description" | "content") => {
    setEditingField(field);
    if (field === "content") {
      setEditValue(skill.content);
    } else {
      setEditValue(skill.metadata[field]);
    }
  };

  const saveEdit = () => {
    if (!editingField) return;
    if (editingField === "content") {
      onUpdate({ content: editValue });
    } else {
      onUpdate({
        metadata: { ...skill.metadata, [editingField]: editValue },
      });
    }
    setEditingField(null);
  };

  const cancelEdit = () => {
    setEditingField(null);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-base leading-none shrink-0">
            {skill.metadata.icon || <IconBolt className="h-5 w-5 text-muted-foreground" />}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground truncate">
              {skill.metadata.name}
            </h3>
            <p className="text-[11px] text-muted-foreground truncate">
              {skill.slug}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.confirm("Open in Finder: " + skill.path)}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            title="Show in Finder"
          >
            <IconFolderOpen className="h-4 w-4" />
          </button>
          {skill.source === "workspace" && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              title="Delete skill"
            >
              <IconTrash className="h-4 w-4" />
            </button>
          )}
          <SettingsToggle checked={skill.enabled} onChange={onToggle} />
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
        {/* Source badge */}
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-muted-foreground">Source</span>
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
              SOURCE_STYLES[skill.source],
            )}
          >
            {SOURCE_LABELS[skill.source]}
          </span>
        </div>

        {/* Metadata: Slug */}
        <MetaField label="Slug" value={skill.slug} />

        {/* Metadata: Name (editable) */}
        <MetaField
          label="Name"
          value={skill.metadata.name}
          editable
          editing={editingField === "name"}
          editValue={editValue}
          onEditValueChange={setEditValue}
          onStartEdit={() => startEdit("name")}
          onSave={saveEdit}
          onCancel={cancelEdit}
        />

        {/* Metadata: Description (editable) */}
        <MetaField
          label="Description"
          value={skill.metadata.description}
          editable
          editing={editingField === "description"}
          editValue={editValue}
          onEditValueChange={setEditValue}
          onStartEdit={() => startEdit("description")}
          onSave={saveEdit}
          onCancel={cancelEdit}
        />

        {/* Metadata: Path */}
        <MetaField label="Location" value={skill.path} mono />

        {/* Permission Modes */}
        {skill.metadata.alwaysAllow &&
          skill.metadata.alwaysAllow.length > 0 && (
            <div>
              <h4 className="text-[12px] font-semibold text-foreground mb-2">
                Permission Modes
              </h4>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <tbody>
                    <tr className="border-b border-border/40">
                      <td className="px-3 py-2 font-medium text-muted-foreground w-[100px]">
                        Explore
                      </td>
                      <td className="px-3 py-2 flex items-center gap-2">
                        <IconX className="h-3.5 w-3.5 text-destructive shrink-0" />
                        <span className="text-foreground/70">
                          Read-only discovery
                        </span>
                      </td>
                    </tr>
                    <tr className="border-b border-border/40">
                      <td className="px-3 py-2 font-medium text-muted-foreground">
                        Ask to Edit
                      </td>
                      <td className="px-3 py-2 flex items-center gap-2">
                        <IconCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span className="text-foreground/70">
                          Ask before modifying
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-medium text-muted-foreground">
                        Auto
                      </td>
                      <td className="px-3 py-2 flex items-center gap-2">
                        <IconMinus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="text-foreground/70">
                          Automatic execution
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="text-[10px] text-muted-foreground">
                  Always allowed:
                </span>
                {skill.metadata.alwaysAllow.map((tool) => (
                  <code
                    key={tool}
                    className="text-[10px] bg-muted/50 px-1.5 py-0.5 rounded"
                  >
                    {tool}
                  </code>
                ))}
              </div>
            </div>
          )}

        {/* Instructions (Markdown, editable) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[12px] font-semibold text-foreground">
              Instructions
            </h4>
            {editingField !== "content" && (
              <button
                type="button"
                onClick={() => startEdit("content")}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
              >
                <IconPencil className="h-3 w-3" />
                Edit
              </button>
            )}
          </div>

          {editingField === "content" ? (
            <div className="space-y-2">
              <textarea
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="w-full min-h-[200px] rounded-lg border border-border bg-background px-3 py-2 text-[13px] font-mono text-foreground resize-y focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="Write skill instructions in Markdown..."
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={saveEdit}
                  className="inline-flex items-center gap-1 h-7 px-3 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 transition-colors"
                >
                  <IconCheck className="h-3.5 w-3.5" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="inline-flex items-center gap-1 h-7 px-3 rounded-md border border-border bg-background text-[12px] text-foreground hover:bg-accent transition-colors"
                >
                  <IconX className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-background/50 px-3 py-3 min-h-[120px]">
              <pre className="text-[13px] text-foreground/80 whitespace-pre-wrap font-sans leading-relaxed">
                {skill.content || "No instructions provided."}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      {showDeleteConfirm && (
        <div className="shrink-0 border-t border-destructive/20 bg-destructive/5 px-4 py-3">
          <p className="text-[12px] text-foreground mb-2">
            Delete &quot;{skill.metadata.name}&quot;? This cannot be undone.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete();
                setShowDeleteConfirm(false);
              }}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-md bg-destructive text-destructive-foreground text-[12px] font-medium hover:bg-destructive/90 transition-colors"
            >
              <IconTrash className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(false)}
              className="inline-flex items-center h-7 px-3 rounded-md border border-border bg-background text-[12px] text-foreground hover:bg-accent transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SkillEmptyState — shown when no skill is selected
// ============================================================================
interface SkillEmptyStateProps {
  hasSkills: boolean;
  onCreateNew: () => void;
}

function SkillEmptyState({ hasSkills, onCreateNew }: SkillEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-8 py-12">
      <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mb-4">
        <IconBolt className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="text-sm font-semibold text-foreground mb-1">
        {hasSkills ? "Select a Skill" : "No Skills Configured"}
      </h3>
      <p className="text-[12px] text-muted-foreground max-w-xs mb-4">
        {hasSkills
          ? "Choose a skill from the list to view its details and edit its configuration."
          : "Skills extend the AI agent's capabilities with specialized instructions and tools."}
      </p>
      <button
        type="button"
        onClick={onCreateNew}
        className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-primary text-primary-foreground text-[13px] font-medium hover:bg-primary/90 transition-colors"
      >
        <IconPlus className="h-4 w-4" />
        Add Skill
      </button>
    </div>
  );
}

// ============================================================================
// SkillCreateForm — add new skill
// ============================================================================
interface SkillCreateFormProps {
  onCreate: (skill: LoadedSkill) => void;
  onCancel: () => void;
}

function SkillCreateForm({ onCreate, onCancel }: SkillCreateFormProps) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [content, setContent] = useState("");

  const handleSubmit = () => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!slug) return;

    onCreate({
      slug,
      metadata: { name, description: desc },
      content,
      path: `skills/${slug}`,
      source: "workspace",
    });

    // Reset
    setName("");
    setDesc("");
    setContent("");
  };

  const isValid = name.trim().length > 0 && desc.trim().length > 0;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-border">
        <h3 className="text-sm font-semibold text-foreground">New Skill</h3>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          <IconX className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
        <div>
          <label className="block text-[12px] font-medium text-foreground mb-1">
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Code Reviewer"
            className="w-full h-9 rounded-lg border border-border bg-background px-3 text-[13px] placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-foreground mb-1">
            Description
          </label>
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="What does this skill do?"
            className="w-full h-9 rounded-lg border border-border bg-background px-3 text-[13px] placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-foreground mb-1">
            Instructions (Markdown)
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write skill instructions..."
            rows={8}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] font-mono placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-2 border-t border-border px-4 py-3">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isValid}
          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-primary text-primary-foreground text-[13px] font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <IconCheck className="h-4 w-4" />
          Create Skill
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center h-8 px-4 rounded-lg border border-border bg-background text-[13px] text-foreground hover:bg-accent transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// MetaField — reusable metadata row with optional inline editing
// ============================================================================
interface MetaFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  editable?: boolean;
  editing?: boolean;
  editValue?: string;
  onEditValueChange?: (v: string) => void;
  onStartEdit?: () => void;
  onSave?: () => void;
  onCancel?: () => void;
}

function MetaField({
  label,
  value,
  mono = false,
  editable = false,
  editing = false,
  editValue = "",
  onEditValueChange,
  onStartEdit,
  onSave,
  onCancel,
}: MetaFieldProps) {
  if (editing) {
    return (
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
        <div className="flex items-start gap-2">
          <input
            type="text"
            value={editValue}
            onChange={(e) => onEditValueChange?.(e.target.value)}
            className="flex-1 h-8 rounded-lg border border-border bg-background px-2.5 text-[13px] focus:outline-none focus:ring-1 focus:ring-ring"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") onSave?.();
              if (e.key === "Escape") onCancel?.();
            }}
          />
          <button
            type="button"
            onClick={onSave}
            className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
          >
            <IconCheck className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-md text-muted-foreground hover:bg-accent transition-colors"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <span className="text-[11px] font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex items-center gap-2 mt-0.5 group">
        {mono ? (
          <code className="text-[12px] text-foreground/70 bg-muted/30 px-1.5 py-0.5 rounded break-all">
            {value}
          </code>
        ) : (
          <span className="text-[13px] text-foreground break-words">
            {value}
          </span>
        )}
        {editable && (
          <button
            type="button"
            onClick={onStartEdit}
            className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground hover:bg-accent transition-all"
          >
            <IconPencil className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
