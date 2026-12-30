export type Note = {
  id: string;
  filePath: string;
  folder: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  color: string;
  paper?: 'default' | 'white' | 'lined-white' | 'lined-dark';
  tags: string[];
  icon?: string;
  isPinned?: boolean;
  isTrashed?: boolean;
  isSubmittal?: boolean;
  /** Preserves any extra YAML frontmatter lines from Obsidian */
  extraFrontmatter?: string[];
};

export type Reminder = {
  id: string;
  text: string;
  dueDate: number;
  createdAt: number;
  updatedAt: number;
  icon?: string;
};

export type VaultImage = {
  id: string;
  name: string;
  filePath: string;
  folder: string;
  url: string;
  ext: string;
  size: number;
  lastModified: number;
};

export type VaultFile = {
  id: string;
  name: string;
  filePath: string;
  folder: string;
  ext: string;
  size: number;
  lastModified: number;
};

export type VaultBase = {
  id: string;
  name: string;
  filePath: string;
  folder: string;
  rawContent: string;
  lastModified: number;
};

export type VaultCanvas = {
  id: string;
  name: string;
  filePath: string;
  folder: string;
  rawContent: string;
  lastModified: number;
};

export type VaultMode = 'none' | 'fs-access' | 'readonly-folder' | 'local-browser';
