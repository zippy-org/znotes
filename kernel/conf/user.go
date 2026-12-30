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

package conf

type User struct {
	UserId                          string       `json:"userId"`
	UserName                        string       `json:"userName"`
	UserAvatarURL                   string       `json:"userAvatarURL"`
	UserHomeBImgURL                 string       `json:"userHomeBImgURL"`
	UserTitles                      []*UserTitle `json:"userTitles"`
	UserIntro                       string       `json:"userIntro"`
	UserNickname                    string       `json:"userNickname"`
	UserCreateTime                  string       `json:"userCreateTime"`
	UserZNotesProExpireTime         float64      `json:"userZNotesProExpireTime"`
	UserToken                       string       `json:"userToken"`
	UserTokenExpireTime             string       `json:"userTokenExpireTime"`
	UserZNotesRepoSize              float64      `json:"userZNotesRepoSize"`
	UserZNotesPointExchangeRepoSize float64      `json:"userZNotesPointExchangeRepoSize"`
	UserZNotesAssetSize             float64      `json:"userZNotesAssetSize"`
	UserTrafficUpload               float64      `json:"userTrafficUpload"`
	UserTrafficDownload             float64      `json:"userTrafficDownload"`
	UserTrafficAPIGet               float64      `json:"userTrafficAPIGet"`
	UserTrafficAPIPut               float64      `json:"userTrafficAPIPut"`
	UserTrafficTime                 float64      `json:"userTrafficTime"`
	UserZNotesSubscriptionPlan      float64      `json:"userZNotesSubscriptionPlan"`   // -1：未订阅，0：标准订阅，1：教育订阅，2：试用订阅
	UserZNotesSubscriptionStatus    float64      `json:"userZNotesSubscriptionStatus"` // -1：未订阅，0：订阅可用，1：订阅封禁，2：订阅过期
	UserZNotesSubscriptionType      float64      `json:"userZNotesSubscriptionType"`   // 0 年付订阅；1 终生订阅；2 月付订阅（目前不支持）
	UserZNotesOneTimePayStatus      float64      `json:"userZNotesOneTimePayStatus"`   // 0 功能特性未付费；1 功能特性已付费
}

type UserTitle struct {
	Name string `json:"name"`
	Desc string `json:"desc"`
	Icon string `json:"icon"`
}

func (user *User) GetCloudRepoAvailableSize() int64 {
	return int64(user.UserZNotesRepoSize - user.UserZNotesAssetSize)
}
