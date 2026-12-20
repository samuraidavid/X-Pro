export type ProjectFileCategory =
  | 'Gradle & Root'
  | 'Manifest & Resources'
  | 'Commands'
  | 'Services & Speech'
  | 'Actions & Data'
  | 'Compose UI';

export interface AndroidProjectFile {
  path: string;
  name: string;
  category: ProjectFileCategory;
  language: 'kotlin' | 'xml' | 'toml' | 'properties' | 'markdown' | 'gradle';
  summary: string;
  highlighted?: boolean;
  content: string;
}
