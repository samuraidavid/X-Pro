import { gradleFiles } from './gradleFiles';
import { manifestAndResFiles } from './manifestAndRes';
import { commandsFiles } from './commandsFiles';
import { serviceFiles } from './serviceFiles';
import { actionsAndDataFiles } from './actionsAndDataFiles';
import { uiFiles } from './uiFiles';
import type { AndroidProjectFile, ProjectFileCategory } from './types';

export type { AndroidProjectFile, ProjectFileCategory };

export const ANDROID_PROJECT_FILES: AndroidProjectFile[] = [
  ...commandsFiles,
  ...gradleFiles,
  ...manifestAndResFiles,
  ...serviceFiles,
  ...actionsAndDataFiles,
  ...uiFiles,
];

export const PROJECT_CATEGORIES: ProjectFileCategory[] = [
  'Commands',
  'Services & Speech',
  'Actions & Data',
  'Compose UI',
  'Manifest & Resources',
  'Gradle & Root',
];
