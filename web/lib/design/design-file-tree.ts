export interface FileTreeNode {
  name: string;
  path: string;
  is_dir: boolean;
  children?: FileTreeNode[];
}

export type DesignFileBrowserRow = {
  node: FileTreeNode;
  path: string;
  depth: number;
  isExpanded: boolean;
  isDir: boolean;
};

function normalizePath(raw: string): { path: string; isExplicitDir: boolean } {
  if (raw.endsWith("/")) {
    return { path: raw.slice(0, -1), isExplicitDir: true };
  }
  return { path: raw, isExplicitDir: false };
}

function isDirectoryPath(path: string, explicitDirs: Set<string>, allPaths: Set<string>): boolean {
  if (explicitDirs.has(path)) return true;
  for (const candidate of allPaths) {
    if (candidate !== path && candidate.startsWith(`${path}/`)) return true;
  }
  return false;
}

function ensureChild(
  parent: FileTreeNode,
  name: string,
  path: string,
  isDir: boolean,
): FileTreeNode {
  const children = parent.children ?? [];
  const existing = children.find((child) => child.path === path);
  if (existing) {
    if (isDir && !existing.is_dir) existing.is_dir = true;
    return existing;
  }
  const node: FileTreeNode = { name, path, is_dir: isDir, children: isDir ? [] : undefined };
  parent.children = [...children, node];
  return node;
}

function compareTreeNodes(a: FileTreeNode, b: FileTreeNode): number {
  if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
  return a.name.localeCompare(b.name);
}

/** Build a nested tree from flat design project file paths. */
export function buildDesignFileTree(rawPaths: string[]): FileTreeNode {
  const root: FileTreeNode = { name: "", path: "", is_dir: true, children: [] };
  const explicitDirs = new Set<string>();
  const normalizedPaths: string[] = [];

  for (const raw of rawPaths) {
    const { path, isExplicitDir } = normalizePath(raw);
    if (!path) continue;
    normalizedPaths.push(path);
    if (isExplicitDir) explicitDirs.add(path);
  }

  const allPaths = new Set(normalizedPaths);

  for (const path of normalizedPaths) {
    const segments = path.split("/").filter(Boolean);
    let current = root;
    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index]!;
      const nodePath = segments.slice(0, index + 1).join("/");
      const isLast = index === segments.length - 1;
      const isDir = isLast ? isDirectoryPath(nodePath, explicitDirs, allPaths) : true;
      current = ensureChild(current, segment, nodePath, isDir);
    }
  }

  if (root.children) {
    root.children.sort(compareTreeNodes);
  }
  return root;
}

export function getDesignVisibleRows(
  tree: FileTreeNode,
  expandedPaths: ReadonlySet<string>,
): DesignFileBrowserRow[] {
  const rows: DesignFileBrowserRow[] = [];

  function walk(node: FileTreeNode, depth: number) {
    if (node.path !== "") {
      rows.push({
        node,
        path: node.path,
        depth,
        isExpanded: expandedPaths.has(node.path),
        isDir: node.is_dir,
      });
    }
    if (!node.is_dir || !node.children) return;
    if (node.path !== "" && !expandedPaths.has(node.path)) return;
    const sorted = [...node.children].sort(compareTreeNodes);
    for (const child of sorted) {
      walk(child, node.path === "" ? depth : depth + 1);
    }
  }

  walk(tree, 0);
  return rows;
}

export function expandDesignAncestors(path: string, expanded: Set<string>): Set<string> {
  const next = new Set(expanded);
  const segments = path.split("/").filter(Boolean);
  for (let index = 1; index < segments.length; index += 1) {
    next.add(segments.slice(0, index).join("/"));
  }
  return next;
}

export function filePathsOnly(paths: string[]): string[] {
  return paths.filter((path) => !path.endsWith("/"));
}
