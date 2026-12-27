/**
 * 检查三（根目录准入）：根目录条目在允许清单内；只留一份 README；构建产物、模型、数据与日志不在根目录。
 *
 * 判定口径（文档规范第 2.1 节规则 1、3）：
 * - 根目录条目按名称与允许清单比对；允许清单可用配置整体覆盖，豁免按条目名登记。
 * - 构建产物、模型、数据与日志按名称与扩展名识别，与允许清单无关；
 *   例外：目录内含 CMake 构建脚本时视为源码目录。
 * - 根目录出现 README_<对象>.md 之类的多份 README 即失败。
 */
import type { RepoGateConfig } from "../config.ts";
import { FileSource, RuleSet } from "../files.ts";
import type { CheckResult } from "../types.ts";

/** 默认允许清单：版本控制与工具配置、构建定义、仓库门面文档、常见源码与资料目录。 */
export const DEFAULT_ROOT_ALLOW = [
  ".babelrc", ".bazelrc", ".browserslistrc",
  ".circleci", ".clang-format", ".clang-tidy", ".cmake-format.yaml", ".coveragerc", ".dockerignore",
  ".editorconfig", ".env.example", ".env.sample", ".env.template", ".eslintrc", ".eslintrc.cjs",
  ".eslintrc.js", ".eslintrc.json", ".eslintignore", ".github", ".gitattributes", ".gitignore",
  ".gitlab-ci.yml", ".gitmodules", ".idea", ".npmrc", ".nvmrc", ".node-version",
  ".pre-commit-config.yaml", ".prettierrc", ".prettierrc.json", ".prettierrc.js", ".prettierignore",
  ".python-version", ".stylelintrc", ".stylelintrc.json", ".tool-versions", ".travis.yml", ".vscode",
  "3rdpart", "AUTHORS", "BUILD", "BUILD.bazel", "CHANGELOG.md", "CHANGES.md", "CMakeLists.txt",
  "CMakePresets.json", "CODE_OF_CONDUCT.md", "CONTRIBUTING.md", "COPYING", "Cargo.lock", "Cargo.toml",
  "Dockerfile", "Dockerfile.*", "Gemfile", "Gemfile.lock", "GNUmakefile", "HISTORY.md", "LICENSE",
  "LICENSE.md", "LICENSE.txt", "MAINTAINERS", "Makefile", "NOTICE", "NOTICE.md", "README.md",
  "RELEASE-NOTES.md", "RELEASE_NOTES.md", "Rakefile", "SECURITY.md", "SUPPORT.md", "VERSION",
  "WORKSPACE", "WORKSPACE.bazel", "api", "app", "apps", "assets", "bin", "bridge",
  "build.gradle", "build.gradle.kts", "charts", "cmake", "common", "compose.*.yaml", "compose.*.yml",
  "compose.yaml", "compose.yml", "config", "configs", "conf", "configure", "configure.ac",
  "conftest.py", "contracts", "core", "deploy", "deployment", "docker", "docker-compose.*.yaml",
  "docker-compose.*.yml", "docker-compose.yaml", "docker-compose.yml", "docs", "examples", "extern",
  "external", "frontend", "go.mod", "go.sum", "gradle.properties", "gradlew", "gradlew.bat", "helm",
  "infra", "jsconfig.json", "k8s", "lib", "libs", "include", "makefile", "makefile.am", "meson.build",
  "modules", "npm-shrinkwrap.json", "package.json", "package-lock.json", "pipfile", "plugins",
  "repo-gate.config.json",
  "pom.xml", "profiles", "proto", "protocol", "public", "pytest.ini", "qa", "requirements*.txt",
  "requirements_*.txt", "run", "runtime", "schemas", "scripts", "sdk", "server", "service",
  "services", "shared", "ske", "source", "spec", "specs", "src", "static", "templates", "tests",
  "test", "third_party", "third-party", "tox.ini", "tools", "tsconfig.*.json", "tsconfig.json",
  "utils", "vendor", "web", "yarn.lock", "pnpm-lock.yaml", "pyproject.toml", "setup.py", "setup.cfg",
  "settings.gradle", "settings.gradle.kts", "go.work", "go.work.sum", "CMakePresets.json",
];

const ARTIFACT_DIRS = new Set([
  "node_modules", "build", "dist", "out", "output", "target", "tmp", "temp", "logs", "log", "__pycache__",
  ".venv", "venv", ".pytest_cache", ".mypy_cache", ".ruff_cache", "coverage", ".nyc_output",
  "artifacts", "outputs",
]);
const ARTIFACT_FILE_RE = /\.(log|zip|tar|tgz|gz|bz2|xz|7z|rar|pt|pth|onnx|engine|tflite|bag|pkl|pickle|sqlite|db|dump|dmp|pyc|pyo|class|so|dll|dylib|exe|bin|pem|key|p12|pfx|jks|keystore|bundle|har|hprof|jsonl|pcap|pcapng)$/i;
const README_RE = /^readme(?:.*\.(md|markdown|txt|rst))?$/i;

function isSourceBuildDir(src: FileSource, name: string): boolean {
  const prefix = `${name}/`;
  return src.all.some((p) => p.startsWith(prefix) && (/(^|\/)CMakeLists\.txt$/.test(p) || p.endsWith(".cmake")));
}

export function checkRootEntries(src: FileSource, cfg: RepoGateConfig): CheckResult {
  const result: CheckResult = {
    id: "root-entries",
    title: "根目录准入",
    status: "pass",
    scanned: 0,
    exempted: 0,
    findings: [],
    advice: [],
  };
  const entries = new Map<string, "dir" | "file">();
  for (const p of src.all) {
    const i = p.indexOf("/");
    const name = i < 0 ? p : p.slice(0, i);
    entries.set(name, i < 0 ? "file" : "dir");
  }
  result.scanned = entries.size;
  const allow = new RuleSet(cfg.rootEntries?.allow ?? DEFAULT_ROOT_ALLOW);
  const deny = new RuleSet(cfg.rootEntries?.deny ?? []);
  const exempt = new RuleSet();
  exempt.addExemptions(cfg.rootEntries?.exempt ?? []);

  for (const [name, kind] of entries) {
    const x = exempt.match(name);
    if (x.matched) {
      if (x.exemption) result.exempted = (result.exempted ?? 0) + 1;
      continue;
    }
    let artifact = kind === "dir" ? ARTIFACT_DIRS.has(name) && !isSourceBuildDir(src, name) : ARTIFACT_FILE_RE.test(name);
    if (deny.test(name)) artifact = true;
    if (artifact) {
      result.findings.push({ path: name, message: "构建产物、模型、数据或日志不入根目录" });
      continue;
    }
    if (kind === "file" && README_RE.test(name) && name !== "README.md") {
      continue;
    }
    if (!allow.test(name)) {
      result.findings.push({
        path: name,
        message: "根目录条目不在允许清单内（登记到配置 rootEntries.allow，或归位到 docs/、scripts/ 等）",
      });
    }
  }

  const readmes = [...entries.keys()].filter((n) => README_RE.test(n) && n !== "README.md");
  for (const r of readmes) {
    result.findings.push({
      path: r,
      message: "根目录只留一份 README.md；面向特定对象的说明并入 docs/，不再新增 README_<对象>.md",
    });
  }
  if (result.findings.length > 0) result.status = "fail";
  return result;
}
