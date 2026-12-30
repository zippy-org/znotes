// ZNotes
// Copyright (c) 2020-present, b3log.org
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package model

import (
	"os"
	"path/filepath"
	"strings"

	"znotes/kernel/lib/logging"
	"znotes/kernel/util"
)

// metaDirName 是笔记本、数据根目录和资源目录下存放元数据的隐藏目录名。
const metaDirName = ".znotes"

// metaDirMarkers 是元数据目录中可能出现的文件，用于识别以其他名称保存的元数据目录。
var metaDirMarkers = []string{
	"conf.json", "sort.json", "assets.json", "history", "filesys_status_check",
	"syncignore", "searchignore", "refsearchignore", "embeddingignore", "indexignore",
	"publishAccess.json", "notebook-crypto-backup.json", "notebook-crypt-backup.json",
	"master-password-migration.json",
}

// migrateMetaDirs 将工作空间中以其他名称保存的元数据目录重命名为 metaDirName，
// 只处理唯一且包含已知元数据文件的隐藏目录，不修改文档内容。
func migrateMetaDirs() {
	dirs := []string{util.DataDir, filepath.Join(util.DataDir, "assets")}
	entries, err := os.ReadDir(util.DataDir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		if entry.IsDir() && !strings.HasPrefix(entry.Name(), ".") && !util.IsReservedFilename(entry.Name()) {
			dirs = append(dirs, filepath.Join(util.DataDir, entry.Name()))
		}
	}
	for _, dir := range dirs {
		migrateMetaDir(dir)
	}
}

func migrateMetaDir(dir string) {
	target := filepath.Join(dir, metaDirName)
	if _, err := os.Stat(target); err == nil {
		return
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}

	var candidate string
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || !strings.HasPrefix(name, ".") || name == metaDirName || name == ".git" {
			continue
		}
		if !hasMetaDirMarker(filepath.Join(dir, name)) {
			continue
		}
		if "" != candidate {
			logging.LogWarnf("skip metadata dir migration in [%s]: several candidates", dir)
			return
		}
		candidate = name
	}
	if "" == candidate {
		return
	}

	from := filepath.Join(dir, candidate)
	if err = os.Rename(from, target); err != nil {
		logging.LogErrorf("migrate metadata dir [%s] to [%s] failed: %s", from, target, err)
		return
	}
	logging.LogInfof("migrated metadata dir [%s] to [%s]", from, target)
}

func hasMetaDirMarker(dir string) bool {
	for _, marker := range metaDirMarkers {
		if _, err := os.Stat(filepath.Join(dir, marker)); err == nil {
			return true
		}
	}
	return false
}
