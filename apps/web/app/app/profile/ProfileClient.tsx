"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Camera,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Link2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import type {
  HfliveAccountContext,
  UserBadgeSummary,
  UserProfile,
} from "@liveboard/shared";
import {
  apiResourceUrl,
  changePassword,
  getHfliveAccountContext,
  getMe,
  listMyBadges,
  setEquippedBadges,
  startHfliveAccountLink,
  syncHfliveAccount,
  updateProfile,
  uploadAvatar,
  uploadProfileBannerDirect,
} from "@/lib/api";
import { ImageCropDialog } from "@/components/ImageCropDialog";
import { AutoTextarea } from "@/components/AutoTextarea";
import { UserBadges } from "@/components/UserBadges";
import { RouteContentSkeleton } from "@/components/system/ProgressiveLoading";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MAX_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_BANNER_UPLOAD_BYTES = 5 * 1024 * 1024;
const AVATAR_OUTPUT_SIZE = 512;
const BANNER_OUTPUT_WIDTH = 1600;
const BANNER_OUTPUT_HEIGHT = 280;

function passwordSettingsUrl(profileUrl: string) {
  const target = new URL(profileUrl);
  target.searchParams.set("action", "password");
  return target.toString();
}

type CropTarget = "avatar" | "banner";

const CROP_CONFIG: Record<
  CropTarget,
  {
    title: string;
    aspect: number;
    outputWidth: number;
    outputHeight: number;
    outputFileName: string;
    confirmLabel: string;
  }
> = {
  avatar: {
    title: "裁剪头像",
    aspect: 1,
    outputWidth: AVATAR_OUTPUT_SIZE,
    outputHeight: AVATAR_OUTPUT_SIZE,
    outputFileName: "avatar.webp",
    confirmLabel: "确认头像",
  },
  banner: {
    title: "裁剪背景",
    aspect: BANNER_OUTPUT_WIDTH / BANNER_OUTPUT_HEIGHT,
    outputWidth: BANNER_OUTPUT_WIDTH,
    outputHeight: BANNER_OUTPUT_HEIGHT,
    outputFileName: "banner.webp",
    confirmLabel: "确认背景",
  },
};

export function ProfileClient() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [account, setAccount] = useState<HfliveAccountContext | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedAt, setProfileSavedAt] = useState<Date | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [awardedBadges, setAwardedBadges] = useState<UserBadgeSummary[]>([]);
  const [equippedBadgeIds, setEquippedBadgeIds] = useState<string[]>([]);
  const [savingBadges, setSavingBadges] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [linkPassword, setLinkPassword] = useState("");
  const [startingLink, setStartingLink] = useState(false);
  const [syncingIdentity, setSyncingIdentity] = useState(false);
  const [identityMessage, setIdentityMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [preferenceMessage, setPreferenceMessage] = useState<string | null>(
    null,
  );
  const [cropTarget, setCropTarget] = useState<CropTarget | null>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [savingCrop, setSavingCrop] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    Promise.all([getMe(), getHfliveAccountContext()])
      .then(([result, accountResult]) => {
        setUser(result.user);
        setAccount(accountResult);
        setDisplayName(result.user.displayName);
        setBio(result.user.bio ?? "");
        if (
          accountResult.linked &&
          new URLSearchParams(window.location.search).get("identity") ===
            "returned"
        ) {
          window.history.replaceState(null, "", window.location.pathname);
          void syncMyProfile();
        }
      })
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载个人信息失败");
      })
      .finally(() => setLoadingProfile(false));
    listMyBadges()
      .then((badgeResult) => {
        setAwardedBadges(badgeResult.badges);
        setEquippedBadgeIds(
          badgeResult.badges
            .filter((badge) => badge.equipped)
            .sort(
              (left, right) =>
                (left.equippedOrder ?? 0) - (right.equippedOrder ?? 0),
            )
            .map((badge) => badge.id),
        );
      })
      .catch(() => undefined);
  }, []);

  async function syncMyProfile() {
    setSyncingIdentity(true);
    setIdentityMessage(null);
    try {
      const refreshedAccount = await syncHfliveAccount();
      const refreshedUser = await getMe();
      setAccount(refreshedAccount);
      setUser(refreshedUser.user);
      setDisplayName(refreshedUser.user.displayName);
      window.dispatchEvent(new Event("liveboard:profile-updated"));
      setIdentityMessage({ kind: "success", text: "统一身份资料已更新" });
    } catch (caught) {
      setIdentityMessage({
        kind: "error",
        text: caught instanceof Error ? caught.message : "同步失败，请稍后重试",
      });
    } finally {
      setSyncingIdentity(false);
    }
  }

  useEffect(() => {
    return () => {
      if (cropSourceUrl) {
        URL.revokeObjectURL(cropSourceUrl);
      }
    };
  }, [cropSourceUrl]);

  const profileDirty = Boolean(
    user &&
    ((!account?.authoritative && displayName.trim() !== user.displayName) ||
      bio.trim() !== (user.bio ?? "")),
  );

  useEffect(() => {
    const protectUnsavedChanges = (event: BeforeUnloadEvent) => {
      if (!profileDirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", protectUnsavedChanges);
    return () =>
      window.removeEventListener("beforeunload", protectUnsavedChanges);
  }, [profileDirty]);

  async function onSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setProfileMessage(null);

    if (!displayName.trim()) {
      setError("显示名不能为空");
      return;
    }

    setSavingProfile(true);

    try {
      const result = await updateProfile({
        ...(!account?.authoritative ? { displayName: displayName.trim() } : {}),
        bio,
      });
      setUser(result.user);
      setDisplayName(result.user.displayName);
      setBio(result.user.bio ?? "");
      window.dispatchEvent(new Event("liveboard:profile-updated"));
      setProfileMessage("个人信息已保存");
      setProfileSavedAt(new Date());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存个人信息失败");
    } finally {
      setSavingProfile(false);
    }
  }

  function selectCropFile(
    event: ChangeEvent<HTMLInputElement>,
    target: CropTarget,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setError(null);
    setProfileMessage(null);

    const label = target === "avatar" ? "头像" : "背景";
    const maxBytes =
      target === "avatar" ? MAX_AVATAR_UPLOAD_BYTES : MAX_BANNER_UPLOAD_BYTES;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(`${label}仅支持 PNG、JPEG 或 WebP 图片`);
      return;
    }

    if (file.size > maxBytes) {
      setError(
        target === "avatar" ? "头像图片不能超过 2MB" : "背景图片不能超过 5MB",
      );
      return;
    }

    if (cropSourceUrl) {
      URL.revokeObjectURL(cropSourceUrl);
    }

    setCropSourceUrl(URL.createObjectURL(file));
    setCropTarget(target);
  }

  function closeCropDialog() {
    if (cropSourceUrl) {
      URL.revokeObjectURL(cropSourceUrl);
    }
    setCropSourceUrl(null);
    setCropTarget(null);
  }

  async function onConfirmCrop(file: File) {
    if (!cropTarget) return;

    setError(null);
    setSavingCrop(true);

    try {
      const result =
        cropTarget === "avatar"
          ? await uploadAvatar(file)
          : await uploadProfileBannerDirect(file);
      setUser(result.user);
      if (cropTarget === "avatar") {
        window.dispatchEvent(new Event("liveboard:profile-updated"));
      }
      setProfileMessage(cropTarget === "avatar" ? "头像已更新" : "背景已更新");
      closeCropDialog();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : cropTarget === "avatar"
            ? "头像上传失败"
            : "背景上传失败",
      );
    } finally {
      setSavingCrop(false);
    }
  }

  async function onChangeOpenMode(openContentInCurrentTab: boolean) {
    setError(null);
    setPreferenceMessage(null);
    if (!user) return;
    setSavingPreference(true);
    try {
      const result = await updateProfile({
        bio: user.bio ?? "",
        openContentInCurrentTab,
      });
      setUser(result.user);
      window.dispatchEvent(new Event("liveboard:profile-updated"));
      setPreferenceMessage(
        openContentInCurrentTab
          ? "文档已改为当前标签页打开"
          : "文档已改为新标签页打开",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存偏好设置失败");
    } finally {
      setSavingPreference(false);
    }
  }

  async function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPasswordMessage(null);

    if (newPassword.length < 8) {
      setError("新密码至少需要 8 位");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致");
      return;
    }

    setSavingPassword(true);

    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("密码已修改");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "修改密码失败");
    } finally {
      setSavingPassword(false);
    }
  }

  async function onStartAccountLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStartingLink(true);
    try {
      const result = await startHfliveAccountLink(linkPassword);
      window.location.assign(result.authorizationUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "无法开始账号关联");
      setStartingLink(false);
    }
  }

  function toggleEquippedBadge(badgeId: string) {
    setProfileMessage(null);
    setError(null);
    setEquippedBadgeIds((current) => {
      if (current.includes(badgeId)) {
        return current.filter((id) => id !== badgeId);
      }
      if (current.length >= 3) {
        setError("最多同时佩戴 3 个徽章");
        return current;
      }
      return [...current, badgeId];
    });
  }

  async function saveEquippedBadges() {
    setSavingBadges(true);
    setError(null);
    try {
      const result = await setEquippedBadges(equippedBadgeIds);
      setAwardedBadges(result.badges);
      setEquippedBadgeIds(
        result.badges
          .filter((badge) => badge.equipped)
          .sort(
            (left, right) =>
              (left.equippedOrder ?? 0) - (right.equippedOrder ?? 0),
          )
          .map((badge) => badge.id),
      );
      const refreshed = await getMe();
      setUser(refreshed.user);
      window.dispatchEvent(new Event("liveboard:profile-updated"));
      setProfileMessage("佩戴徽章已更新");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存佩戴徽章失败");
    } finally {
      setSavingBadges(false);
    }
  }

  if (loadingProfile) {
    return <RouteContentSkeleton />;
  }

  if (!user || !account) {
    return (
      <div className="workspace">
        <p className="error-text">{error ?? "无法加载个人信息"}</p>
      </div>
    );
  }

  return (
    <div className="workspace profile-settings">
      {error ? <p className="error-text">{error}</p> : null}

      <section className="workbench profile-layout">
        <div className="workbench-main">
          <div className="profile-settings-intro">
            <div className="profile-avatar-preview" aria-hidden="true">
              {(account.authoritative && account.identity?.picture) ||
              user.avatarUrl ? (
                <img
                  alt=""
                  src={apiResourceUrl(
                    (account.authoritative && account.identity?.picture) ||
                      user.avatarUrl!,
                  )}
                />
              ) : (
                displayName.trim().slice(0, 1).toUpperCase() || "L"
              )}
            </div>
            <div>
              <strong>{user.displayName}</strong>
              <span>
                @{account.identity?.preferredUsername ?? user.username}
              </span>
              <p>
                {account.authoritative
                  ? "统一账号资料在 HFLive Auth 修改；这里管理你的 LiveBoard 个人主页。"
                  : "管理个人主页和账号设置。"}
              </p>
            </div>
          </div>
          <div className="panel-head">
            <div>
              <h2>
                <UserRound aria-hidden="true" className="heading-icon" />
                个人主页
              </h2>
            </div>
          </div>

          <form className="profile-form" onSubmit={onSaveProfile}>
            <div className="profile-banner-editor">
              <div className="profile-banner-preview" aria-hidden="true">
                {user?.bannerUrl ? (
                  <img alt="" src={apiResourceUrl(user.bannerUrl)} />
                ) : (
                  <ImagePlus />
                )}
              </div>
              <div className="profile-banner-actions">
                <div>
                  <strong>个人主页背景</strong>
                  <p className="muted">
                    支持 PNG、JPEG、WebP，图片不超过 5MB。
                  </p>
                </div>
                <input
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => selectCropFile(event, "banner")}
                  ref={bannerInputRef}
                  type="file"
                />
                <Button
                  variant="secondary"
                  className="button secondary"
                  disabled={savingCrop}
                  onClick={() => bannerInputRef.current?.click()}
                  type="button"
                >
                  <ImagePlus aria-hidden="true" className="button-icon" />
                  {savingCrop ? "上传中" : "更换背景"}
                </Button>
              </div>
            </div>
            <div className="profile-avatar-row">
              <div className="profile-avatar-preview" aria-hidden="true">
                {(account?.authoritative && account.identity?.picture) ||
                user?.avatarUrl ? (
                  <img
                    alt=""
                    src={apiResourceUrl(
                      (account?.authoritative && account.identity?.picture) ||
                        user!.avatarUrl!,
                    )}
                  />
                ) : (
                  displayName.trim().slice(0, 1).toUpperCase() || "L"
                )}
              </div>
              <div>
                <strong>头像</strong>
                <p className="muted">
                  {account?.authoritative
                    ? "头像由 HFLive Auth 管理。"
                    : "支持 PNG、JPEG、WebP，原图不超过 2MB。"}
                </p>
                <input
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => selectCropFile(event, "avatar")}
                  ref={avatarInputRef}
                  type="file"
                />
                {account?.authoritative ? (
                  <ButtonLink
                    variant="secondary"
                    className="button secondary"
                    render={<a href={account.profileUrl} />}
                  >
                    <ExternalLink aria-hidden="true" className="button-icon" />
                    前往 HFLive Auth 修改
                  </ButtonLink>
                ) : (
                  <Button
                    variant="secondary"
                    className="button secondary"
                    onClick={() => avatarInputRef.current?.click()}
                    type="button"
                  >
                    <Camera aria-hidden="true" className="button-icon" />
                    上传头像
                  </Button>
                )}
              </div>
            </div>
            {!account.authoritative ? (
              <label className="label" htmlFor="profile-display-name">
                显示名
                <Input
                  className="input"
                  id="profile-display-name"
                  onChange={(event) => setDisplayName(event.target.value)}
                  readOnly={Boolean(account?.authoritative)}
                  value={displayName}
                />
              </label>
            ) : null}
            <label className="label" htmlFor="profile-bio">
              个人简介
              <AutoTextarea
                className="textarea profile-bio-input"
                id="profile-bio"
                maxLength={500}
                onChange={(event) => setBio(event.target.value)}
                placeholder="介绍一下自己"
                rows={5}
                value={bio}
              />
              <small className="muted">{bio.length}/500</small>
            </label>
            {profileMessage ? (
              <p className="success-text">{profileMessage}</p>
            ) : null}
            <div className="button-row left">
              <Button
                className="button"
                disabled={savingProfile || !profileDirty}
                type="submit"
              >
                {savingProfile ? "保存中" : "保存信息"}
              </Button>
              <span className="save-state" aria-live="polite">
                {savingProfile
                  ? "正在保存"
                  : profileDirty
                    ? "有未保存的修改"
                    : profileSavedAt
                      ? `已保存 ${profileSavedAt.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`
                      : "没有未保存的修改"}
              </span>
            </div>
          </form>
        </div>

        <aside className="workbench-side">
          <section className="action-panel profile-identity-panel">
            <h2>
              <ShieldCheck aria-hidden="true" className="heading-icon" />
              账号资料
            </h2>
            {account?.linked ? (
              <>
                <div className="profile-readonly-grid">
                  <div>
                    <span>登录用户名</span>
                    <strong>
                      {account.identity?.preferredUsername ?? "-"}
                    </strong>
                    <a
                      aria-label="修改登录用户名"
                      className="profile-account-edit"
                      href={account.profileUrl}
                    >
                      修改
                    </a>
                  </div>
                  <div>
                    <span>邮箱</span>
                    <strong>{account.identity?.email ?? "-"}</strong>
                    <a
                      aria-label="修改邮箱"
                      className="profile-account-edit"
                      href={account.profileUrl}
                    >
                      修改
                    </a>
                  </div>
                  {account.authoritative ? (
                    <div>
                      <span>登录密码</span>
                      <strong>由 HFLive Auth 管理</strong>
                      <a
                        aria-label="前往 HFLive Auth 修改密码"
                        className="profile-account-edit"
                        href={passwordSettingsUrl(account.profileUrl)}
                      >
                        修改
                      </a>
                    </div>
                  ) : null}
                </div>
                {account.identity?.syncState === "PROFILE_CONFLICT" ? (
                  <p className="identity-warning" role="status">
                    统一资料存在命名冲突，身份关联保持有效；请联系管理员处理。
                  </p>
                ) : null}
                <Button
                  variant="secondary"
                  className="button secondary"
                  disabled={syncingIdentity}
                  onClick={() => void syncMyProfile()}
                  type="button"
                >
                  {syncingIdentity ? "同步中…" : "同步最新资料"}
                </Button>
                {identityMessage ? (
                  <p
                    className={
                      identityMessage.kind === "success"
                        ? "success-text"
                        : "error-text"
                    }
                    role="status"
                  >
                    {identityMessage.text}
                  </p>
                ) : null}
              </>
            ) : account?.hfliveOidc && account.localPasswordEnabled ? (
              <form
                className="form identity-link-form"
                onSubmit={onStartAccountLink}
              >
                <p className="muted">
                  关联后可使用 HFLive Auth 登录；LiveBoard
                  权限与业务资料不会改变。
                </p>
                <label className="label">
                  当前 LiveBoard 密码
                  <Input
                    autoComplete="current-password"
                    className="input"
                    minLength={8}
                    onChange={(event) => setLinkPassword(event.target.value)}
                    required
                    type="password"
                    value={linkPassword}
                  />
                </label>
                <Button
                  variant="secondary"
                  type="submit"
                  className="button secondary"
                  disabled={startingLink}
                >
                  <Link2 aria-hidden="true" className="button-icon" />
                  {startingLink ? "正在跳转…" : "关联 HFLive Auth"}
                </Button>
              </form>
            ) : (
              <p className="muted">
                {account?.hfliveOidc
                  ? "此账号暂不支持自助关联，请联系管理员。"
                  : "当前实例使用本地身份。"}
              </p>
            )}
          </section>
          <section className="action-panel profile-badge-panel">
            <h2>
              <BadgeCheck aria-hidden="true" className="heading-icon" />
              我的徽章
            </h2>
            {awardedBadges.length ? (
              <>
                <p className="muted">
                  选择最多 3 个公开展示，选择顺序即展示顺序。
                </p>
                <div className="profile-badge-choices">
                  {awardedBadges.map((badge) => (
                    <label key={badge.id}>
                      <input
                        checked={equippedBadgeIds.includes(badge.id)}
                        onChange={() => toggleEquippedBadge(badge.id)}
                        type="checkbox"
                      />
                      <UserBadges badges={[badge]} />
                    </label>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="button secondary"
                  disabled={savingBadges}
                  onClick={() => void saveEquippedBadges()}
                  type="button"
                >
                  {savingBadges
                    ? "保存中"
                    : `保存佩戴（${equippedBadgeIds.length}/3）`}
                </Button>
              </>
            ) : (
              <p className="muted">尚未获得徽章。</p>
            )}
          </section>
          <section className="action-panel profile-preference-panel">
            <h2>偏好设置</h2>
            <p className="muted">
              打开文档、帖子、用户主页等站内链接时，默认用新标签页还是当前标签页展示。切换后立即生效。
            </p>
            <div className="segmented-control profile-open-mode">
              <Button
                variant="ghost"
                size="sm"
                className={user?.openContentInCurrentTab ? "" : "active"}
                disabled={savingPreference || !user}
                onClick={() => void onChangeOpenMode(false)}
                type="button"
              >
                新标签页
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={user?.openContentInCurrentTab ? "active" : ""}
                disabled={savingPreference || !user}
                onClick={() => void onChangeOpenMode(true)}
                type="button"
              >
                当前标签页
              </Button>
            </div>
            {preferenceMessage ? (
              <p className="success-text">{preferenceMessage}</p>
            ) : null}
          </section>
          {account?.localPasswordEnabled &&
          (!account.authoritative ||
            (account.breakglass && user?.systemRole === "super_admin")) ? (
            <details className="password-disclosure">
              <summary>
                <span>
                  <KeyRound aria-hidden="true" className="heading-icon" />
                  {account?.authoritative ? "修改应急登录密码" : "修改密码"}
                </span>
              </summary>
              <form
                className="form disclosure-body"
                onSubmit={onChangePassword}
              >
                {account?.authoritative ? (
                  <p className="muted">此密码仅用于 LiveBoard 应急登录。</p>
                ) : null}
                <label className="label">
                  {account?.authoritative ? "当前应急登录密码" : "当前密码"}
                  <Input
                    autoComplete="current-password"
                    className="input"
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    type="password"
                    value={currentPassword}
                  />
                </label>
                <label className="label">
                  新密码
                  <Input
                    autoComplete="new-password"
                    className="input"
                    onChange={(event) => setNewPassword(event.target.value)}
                    type="password"
                    value={newPassword}
                  />
                </label>
                <label className="label">
                  确认新密码
                  <Input
                    autoComplete="new-password"
                    className="input"
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    type="password"
                    value={confirmPassword}
                  />
                </label>
                {passwordMessage ? (
                  <p className="success-text">{passwordMessage}</p>
                ) : null}
                <Button
                  className="button"
                  disabled={savingPassword}
                  type="submit"
                >
                  {savingPassword
                    ? "修改中"
                    : account?.authoritative
                      ? "修改应急登录密码"
                      : "修改密码"}
                </Button>
              </form>
            </details>
          ) : null}
        </aside>
      </section>

      {cropTarget && cropSourceUrl ? (
        <ImageCropDialog
          aspect={CROP_CONFIG[cropTarget].aspect}
          confirmLabel={CROP_CONFIG[cropTarget].confirmLabel}
          onCancel={closeCropDialog}
          onConfirm={(file) => void onConfirmCrop(file)}
          outputFileName={CROP_CONFIG[cropTarget].outputFileName}
          outputHeight={CROP_CONFIG[cropTarget].outputHeight}
          outputWidth={CROP_CONFIG[cropTarget].outputWidth}
          saving={savingCrop}
          sourceUrl={cropSourceUrl}
          title={CROP_CONFIG[cropTarget].title}
        />
      ) : null}
    </div>
  );
}
