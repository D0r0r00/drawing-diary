import { UserRound } from "lucide-react";
import { useRef, useState } from "react";
import type { ChangeEvent } from "react";

import { uploadImageBlob } from "../../../api/image";
import { updateMyProfile } from "../services/profileService";

import type { ProfilePatch, ProfileUser } from "../types/profile";

import "../../canvas/styles/dialogs.css";

interface ProfileEditDialogProps {
  user: ProfileUser;
  onSaved: (result: {
    nickname: string;
    profileImageUrl: string | null;
    bio: string | undefined;
  }) => void;
  onClose: () => void;
}

const MAX_BIO_LENGTH = 500;

export default function ProfileEditDialog({
  user,
  onSaved,
  onClose,
}: ProfileEditDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nickname, setNickname] = useState(user.nickname);
  const [bio, setBio] = useState(user.bio ?? "");
  const [imageUrl, setImageUrl] = useState<string | null>(user.profileImageUrl);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const busy = uploading || saving;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    // 같은 파일을 다시 선택할 수 있도록 초기화
    e.target.value = "";

    if (!file) return;

    setError("");

    try {
      setUploading(true);

      const { url } = await uploadImageBlob(file, file.name);

      setImageUrl(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "이미지 업로드에 실패했어요.",
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    const trimmedNickname = nickname.trim();

    if (!trimmedNickname) {
      setError("닉네임을 입력해주세요.");
      return;
    }

    // 바뀐 필드만 전송
    const patch: ProfilePatch = {};

    if (trimmedNickname !== user.nickname) {
      patch.nickname = trimmedNickname;
    }

    if (bio !== (user.bio ?? "")) {
      patch.bio = bio;
    }

    if ((imageUrl ?? "") !== (user.profileImageUrl ?? "")) {
      patch.profileImageUrl = imageUrl ?? "";
    }

    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    try {
      setSaving(true);
      setError("");

      const result = await updateMyProfile(patch);

      onSaved(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했어요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="프로필 수정"
    >
      <div className="pd-dialog">
        <header className="pd-header">
          <span>프로필 수정</span>
        </header>

        <div className="pd-body">
          <div className="pd-label">프로필 사진</div>

          <div className="pf-photo-row">
            <div className="pf-photo-preview">
              {imageUrl ? (
                <img src={imageUrl} alt="프로필 미리보기" />
              ) : (
                <UserRound size={28} aria-hidden="true" />
              )}
            </div>

            <div className="pf-photo-buttons">
              <button
                type="button"
                className="pd-button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                {uploading ? "업로드 중..." : "사진 변경"}
              </button>

              {imageUrl && (
                <button
                  type="button"
                  className="pd-link"
                  onClick={() => setImageUrl(null)}
                  disabled={busy}
                >
                  사진 제거
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              hidden
              onChange={handleFileChange}
            />
          </div>

          <div className="pd-label">닉네임</div>

          <input
            type="text"
            className="pd-select"
            value={nickname}
            maxLength={30}
            onChange={(e) => setNickname(e.target.value)}
            disabled={busy}
          />

          <div className="pd-label">
            소개 {bio.length}/{MAX_BIO_LENGTH}
          </div>

          <textarea
            className="pd-textarea"
            placeholder="자기소개를 적어보세요"
            value={bio}
            maxLength={MAX_BIO_LENGTH}
            onChange={(e) => setBio(e.target.value)}
            disabled={busy}
          />

          {error && <p className="pd-error">{error}</p>}
        </div>

        <footer className="pd-footer">
          <button
            type="button"
            className="pd-button"
            onClick={onClose}
            disabled={saving}
          >
            취소
          </button>

          <button
            type="button"
            className="pd-button primary"
            onClick={handleSave}
            disabled={busy}
          >
            {saving ? "저장 중..." : "저장"}
          </button>
        </footer>
      </div>
    </div>
  );
}
