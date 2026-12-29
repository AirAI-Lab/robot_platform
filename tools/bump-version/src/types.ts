/**
 * 十仓一键升版脚本的类型定义。
 */

/** 升版动作类型 */
export type ActionKind =
  | 'version_file'
  | 'package_version'
  | 'package_lock_root'
  | 'doc_header'
  | 'doc_header_scan'
  | 'metadata_line'
  | 'text_literal'
  | 'maven_project_version'
  | 'changelog_add_version';

/** 单条升版动作 */
export interface BumpAction {
  kind: ActionKind;
  /** 仓库根下的相对路径；文首扫描动作不填（按门禁口径自动识别文件） */
  file?: string;
  /** 旧版本；缺省时取清单 defaultFrom */
  from?: string;
  /** 新版本；缺省时取清单 defaultTo */
  to?: string;
  /** metadata_line 的键名锚点；text_literal 的说明 */
  anchor?: string;
  /** text_literal 的行内旧写法 */
  oldText?: string;
  /** text_literal 的行内新写法 */
  newText?: string;
  /** 变更日志：是否迁移未发布正文到新版本节 */
  migrateUnreleased?: boolean;
  /** 变更日志：新节标题模板，可用 {version} 与 {date}；缺省「## v{version}（{date}）」 */
  heading?: string;
}

/** 单仓配置 */
export interface RepoConfig {
  /** 仓库标识（与清单键一致） */
  repoId: string;
  /** 仓库正式名称 */
  description?: string;
  /** 本仓禁触路径（glob） */
  forbiddenPaths?: string[];
  /** 升版动作列表 */
  actions: BumpAction[];
}

/** 升版清单根 */
export interface BumpManifest {
  schemaVersion: number;
  defaultFrom?: string;
  defaultTo?: string;
  date?: string;
  /** 全局禁触路径（glob） */
  forbiddenPaths?: string[];
  /** 按仓库标识索引的配置 */
  repos: Record<string, RepoConfig>;
}

/** 计划变更项 */
export interface PlannedChange {
  repoId: string;
  file: string;
  kind: ActionKind;
  summary: string;
}

/** 问题项 */
export interface Issue {
  repoId: string;
  file?: string;
  severity: 'error' | 'warn';
  message: string;
}

/** 跳过项（幂等：已到目标版本；或文首扫描判定保持不动并写明理由） */
export interface SkippedChange {
  repoId: string;
  file: string;
  kind: ActionKind;
  summary: string;
}

/** 执行结果 */
export interface BumpResult {
  mode: 'dry-run' | 'write';
  repoRoot: string;
  repos: string[];
  planned: PlannedChange[];
  issues: Issue[];
  skipped: SkippedChange[];
}

/** 运行参数 */
export interface BumpOptions {
  mode: 'dry-run' | 'write';
  /** 仓库根目录绝对路径 */
  repoRoot: string;
  /** 要处理的仓库标识列表 */
  repoIds: string[];
  /** 清单对象 */
  manifest: BumpManifest;
  /** 旧版本；覆盖 defaultFrom */
  from?: string;
  /** 新版本；覆盖 defaultTo */
  to?: string;
  /** 变更日志日期 YYYY-MM-DD */
  date?: string;
}
