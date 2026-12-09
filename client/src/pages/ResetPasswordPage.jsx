import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '../account.css';
import { getErrorMessage, getStatus } from '../api';
import { resetPassword, resetPasswordStart } from '../authApi';
import PasswordChecklist from '../components/PasswordChecklist';
import { checkPassword } from '../utils/passwordRules';
import Banner from '../ui/Banner';
import Button from '../ui/Button';
import Field from '../ui/Field';
import OtpInput from '../ui/OtpInput';
import PasswordField from '../ui/PasswordField';
import { useToast } from '../ui/toastContext';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Забыли пароль: 1) почта и код из письма, 2) новый пароль
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const strength = checkPassword(password, email);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendCode() {
    if (!EMAIL_RE.test(email.trim())) {
      setProblem('Введите корректный e-mail');
      return;
    }
    setSending(true);
    setProblem('');
    try {
      const data = await resetPasswordStart(email.trim());
      setCodeSent(true);
      setCooldown(data.resendAfterSeconds ?? 60);
    } catch (error) {
      const message = getErrorMessage(error);
      setProblem(message);
      const wait = /через (\d+) с/.exec(message);
      if (getStatus(error) === 429 && wait) { setCodeSent(true); setCooldown(Number(wait[1])); }
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (code.length < 6) return setProblem('Введите 6-значный код из письма');
    if (!strength.rules.every((rule) => rule.ok)) return setProblem('Пароль не соответствует требованиям');
    if (password !== confirm) return setProblem('Пароли не совпадают');
    setSaving(true);
    setProblem('');
    try {
      await resetPassword(email.trim(), code, password);
      toast.success('Пароль изменён. Войдите с новым паролем');
      navigate('/');
    } catch (error) {
      setProblem(getErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <div className="register">
      <title>Сброс пароля — Твоя клиника</title>
      <div className="page-head">
        <div>
          <h1>Сброс пароля</h1>
          <p>Мы отправим код на почту аккаунта, после этого можно задать новый пароль</p>
        </div>
      </div>

      <div className="stack form-narrow">
        {problem && <Banner kind="error">{problem}</Banner>}

        <div className="email-row">
          <Field label="E-mail аккаунта">
            {(props) => (
              <input
                {...props}
                type="email"
                value={email}
                disabled={codeSent}
                onChange={(event) => { setEmail(event.target.value); setProblem(''); }}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (!codeSent) sendCode(); } }}
                autoComplete="email"
                placeholder="name@mail.by"
                autoFocus
              />
            )}
          </Field>
          {!codeSent && <Button variant="primary" loading={sending} onClick={sendCode}>Отправить код</Button>}
        </div>

        {codeSent && (
          <form onSubmit={handleSubmit} noValidate className="stack">
            <div className="code-block">
              <p>Код отправлен на <strong>{email.trim()}</strong>. Письмо приходит в течение минуты.</p>
              <OtpInput value={code} onChange={(value) => { setCode(value); setProblem(''); }} disabled={saving} autoFocus />
              <div className="code-actions">
                <Button loading={sending} disabled={cooldown > 0} onClick={sendCode}>
                  {cooldown > 0 ? `Отправить ещё раз через ${cooldown} с` : 'Отправить ещё раз'}
                </Button>
              </div>
            </div>
            <div className="stack-tight">
              <PasswordField label="Новый пароль" value={password} onChange={(value) => { setPassword(value); setProblem(''); }} autoComplete="new-password" />
              <PasswordChecklist result={strength} touched={password.length > 0} />
            </div>
            <PasswordField
              label="Повторите пароль"
              value={confirm}
              onChange={(value) => { setConfirm(value); setProblem(''); }}
              error={confirm.length > 0 && confirm !== password ? 'Пароли не совпадают' : undefined}
              autoComplete="new-password"
            />
            <Button type="submit" variant="primary" loading={saving}>Сменить пароль</Button>
          </form>
        )}

        <p><Link to="/">Вернуться ко входу</Link></p>
      </div>
    </div>
  );
}
