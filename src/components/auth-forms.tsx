"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { safeNext } from "@/lib/next-param";
import { fieldErrors, forgotSchema, formValues, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import { requestPasswordReset, resendConfirmation, signIn, signInWithGoogle, signUp, updatePassword } from "@/services/auth-service";
import { AuthCard, Field, FormMessage, primaryButton } from "@/components/ui/form";

type Errors = Record<string, string>;
const linkClass = "font-medium text-brand-600 hover:text-brand-700 hover:underline";

function GoogleButton({ next }: { next: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle(next);
    if (!result.ok) {
      setError(result.message);
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <p className="text-center text-xs text-slate-500">hoặc</p>
      {error && <FormMessage kind="error">{error}</FormMessage>}
      <button type="button" onClick={start} disabled={busy} className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-neutral-50 disabled:opacity-60">
        {busy ? "Đang chuyển đến Google..." : "Tiếp tục với Google"}
      </button>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params?.get("next") ?? null);
  const verified = params?.get("verified") === "1";
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const oauthFailed = Boolean(params?.get("error"));

  // Đã đăng nhập (vừa quay về từ Google hoặc từ liên kết xác nhận): đi tiếp luôn.
  useEffect(() => {
    if (user) router.replace(next ?? "/");
  }, [user, next, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = loginSchema.safeParse(formValues(e.currentTarget));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setMessage(null);
    setUnconfirmedEmail(null);
    setResent(false);
    setBusy(true);
    const result = await signIn(parsed.data.identifier, parsed.data.password);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      if (result.unconfirmed && parsed.data.identifier.includes("@")) setUnconfirmedEmail(parsed.data.identifier);
      return;
    }
    router.push(next ?? "/");
  }

  async function resend() {
    if (!unconfirmedEmail) return;
    const result = await resendConfirmation(unconfirmedEmail);
    if (result.ok) setResent(true);
    else setMessage(result.message);
  }

  return (
    <AuthCard title="Đăng nhập">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {verified && !message && <FormMessage kind="success">Email đã được xác nhận. Bạn có thể đăng nhập.</FormMessage>}
        {oauthFailed && !message && <FormMessage kind="error">Đăng nhập không thành công hoặc liên kết đã hết hạn, vui lòng thử lại.</FormMessage>}
        {message && <FormMessage kind="error">{message}</FormMessage>}
        {unconfirmedEmail && (
          <button type="button" onClick={resend} disabled={resent} className={`${linkClass} text-sm disabled:text-slate-400 disabled:no-underline`}>
            {resent ? "Đã gửi lại email xác nhận" : "Gửi lại email xác nhận"}
          </button>
        )}
        <Field label="Email hoặc tên đăng nhập" name="identifier" autoComplete="username" error={errors.identifier} />
        <Field label="Mật khẩu" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? "Đang đăng nhập..." : "Đăng nhập"}
        </button>
      </form>
      <GoogleButton next={next} />
      <p className="mt-5 text-sm text-slate-600">
        <Link href="/forgot-password/" className={linkClass}>Quên mật khẩu?</Link>
        {" · "}
        <Link href={next ? `/register/?next=${encodeURIComponent(next)}` : "/register/"} className={linkClass}>Tạo tài khoản</Link>
      </p>
    </AuthCard>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams()?.get("next") ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = registerSchema.safeParse(formValues(e.currentTarget));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setMessage(null);
    setBusy(true);
    const result = await signUp(parsed.data.email, parsed.data.password);
    setBusy(false);
    if (!result.ok) return setMessage(result.message);
    if (result.needsConfirm) return setSentTo(parsed.data.email.toLowerCase());
    router.push(next ?? "/");
  }

  async function resend() {
    if (!sentTo) return;
    setMessage(null);
    const result = await resendConfirmation(sentTo);
    if (result.ok) setResent(true);
    else setMessage(result.message);
  }

  const loginHref = next ? `/login/?next=${encodeURIComponent(next)}` : "/login/";

  if (sentTo) {
    return (
      <AuthCard title="Kiểm tra email">
        <div className="space-y-4">
          <FormMessage kind="success">
            Chúng tôi đã gửi liên kết xác nhận đến <strong className="font-semibold">{sentTo}</strong>. Hãy mở email và bấm vào liên kết để hoàn tất đăng ký.
          </FormMessage>
          {message && <FormMessage kind="error">{message}</FormMessage>}
          <button type="button" onClick={resend} disabled={resent} className={`${primaryButton} w-full`}>
            {resent ? "Đã gửi lại" : "Gửi lại email"}
          </button>
        </div>
        <p className="mt-5 text-sm text-slate-600">
          <Link href={loginHref} className={linkClass}>Về trang đăng nhập</Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Tạo tài khoản">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {message && <FormMessage kind="error">{message}</FormMessage>}
        <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} error={errors.email} />
        <Field label="Mật khẩu (tối thiểu 8 ký tự)" name="password" type="password" autoComplete="new-password" error={errors.password} />
        <Field label="Xác nhận mật khẩu" name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? "Đang tạo tài khoản..." : "Đăng ký"}
        </button>
      </form>
      <GoogleButton next={next} />
      <p className="mt-5 text-sm text-slate-600">
        Đã có tài khoản? <Link href={loginHref} className={linkClass}>Đăng nhập</Link>
      </p>
    </AuthCard>
  );
}

export function ForgotPasswordForm() {
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = forgotSchema.safeParse(formValues(e.currentTarget));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    await requestPasswordReset(parsed.data.email);
    setBusy(false);
    setSent(true);
  }

  return (
    <AuthCard title="Quên mật khẩu">
      {sent ? (
        <FormMessage kind="success">Nếu email tồn tại trong hệ thống, bạn sẽ nhận được liên kết đặt lại mật khẩu.</FormMessage>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Field label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
          <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
            {busy ? "Đang gửi..." : "Gửi liên kết đặt lại"}
          </button>
        </form>
      )}
      <p className="mt-4 text-xs leading-5 text-slate-500">Tài khoản tạo bằng tên đăng nhập không có email để nhận liên kết đặt lại mật khẩu.</p>
      <p className="mt-4 text-sm"><Link href="/login/" className={linkClass}>Về trang đăng nhập</Link></p>
    </AuthCard>
  );
}

export function ResetPasswordForm() {
  const { loading, user } = useAuth();
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = resetSchema.safeParse(formValues(e.currentTarget));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setMessage(null);
    setBusy(true);
    const result = await updatePassword(parsed.data.password);
    setBusy(false);
    if (!result.ok) return setMessage(result.message);
    router.push("/account/");
  }

  if (loading) return <div className="mx-auto h-40 max-w-sm animate-pulse rounded-lg bg-neutral-200" aria-busy="true" />;
  if (!user) {
    return (
      <AuthCard title="Đặt lại mật khẩu">
        <FormMessage kind="error">Liên kết không hợp lệ hoặc đã hết hạn.</FormMessage>
        <p className="mt-4 text-sm"><Link href="/forgot-password/" className={linkClass}>Yêu cầu liên kết mới</Link></p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Đặt mật khẩu mới">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {message && <FormMessage kind="error">{message}</FormMessage>}
        <Field label="Mật khẩu mới (tối thiểu 8 ký tự)" name="password" type="password" autoComplete="new-password" error={errors.password} />
        <Field label="Nhập lại mật khẩu" name="confirm" type="password" autoComplete="new-password" error={errors.confirm} />
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? "Đang lưu..." : "Lưu mật khẩu"}
        </button>
      </form>
    </AuthCard>
  );
}
