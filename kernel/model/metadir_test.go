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
	"testing"

	"znotes/kernel/util"
)

func TestMigrateMetaDirs(t *testing.T) {
	dataDir := t.TempDir()
	oldDataDir := util.DataDir
	util.DataDir = dataDir
	defer func() { util.DataDir = oldDataDir }()

	box := filepath.Join(dataDir, "20260714224920-uf9kri8")
	mustWrite(t, filepath.Join(box, ".meta", "conf.json"), `{"name":"Test"}`)
	mustWrite(t, filepath.Join(box, "20260714224920-aaaaaaa.sy"), `{}`)
	mustWrite(t, filepath.Join(dataDir, ".meta", "indexignore"), "")
	mustWrite(t, filepath.Join(dataDir, "assets", ".meta", "assets.json"), "{}")
	mustWrite(t, filepath.Join(dataDir, "assets", ".cache", "x.bin"), "")

	migrateMetaDirs()

	for _, p := range []string{
		filepath.Join(box, metaDirName, "conf.json"),
		filepath.Join(dataDir, metaDirName, "indexignore"),
		filepath.Join(dataDir, "assets", metaDirName, "assets.json"),
		filepath.Join(dataDir, "assets", ".cache", "x.bin"),
		filepath.Join(box, "20260714224920-aaaaaaa.sy"),
	} {
		if _, err := os.Stat(p); err != nil {
			t.Fatalf("expected %s: %v", p, err)
		}
	}

	// 已存在目标目录时不再迁移
	mustWrite(t, filepath.Join(box, ".other", "conf.json"), "{}")
	migrateMetaDirs()
	if _, err := os.Stat(filepath.Join(box, ".other", "conf.json")); err != nil {
		t.Fatalf("unexpected migration of a second candidate: %v", err)
	}
}

func mustWrite(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}
