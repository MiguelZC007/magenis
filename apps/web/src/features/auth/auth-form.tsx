'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { API_ENDPOINTS, type SignInResult } from '@magenis/api-contract';
import { remember } from '@/lib/api/session';
import { request } from '@/lib/api/request';
import { Link, useRouter } from '@/i18n/navigation';
import { Feedback } from '@/components/feedback';

export function AuthForm({
  mode,
  from,
}: {
  mode: 'signIn' | 'signUp' | 'adminSignIn';
  from?: string;
}) {
  const t = useTranslations('auth'),
    router = useRouter(),
    [error, setError] = useState<unknown>(null);
  const admin = mode === 'adminSignIn',
    registering = mode === 'signUp';
  const schema = z.object({
    identifier: admin ? z.email(t('emailFormat')) : z.string().trim().min(1, t('required')),
    password: z.string().min(registering ? 8 : 1, t(registering ? 'passwordLength' : 'required')),
    name: registering ? z.string().trim().min(1, t('required')) : z.string(),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '', name: '' },
  });
  function inputProps(key:'name'|'identifier'|'password') {
    const {ref,...props}=register(key);
    return {...props,inputRef:ref};
  }
  const destination = admin ? '/admin/products' : from === 'cart' ? '/cart' : '/my-orders';
  return (
    <section className="narrow">
      <h1>{t(mode)}</h1>
      <form
        noValidate
        className="form"
        onSubmit={handleSubmit(async (values) => {
          try {
            setError(null);
            const body = admin
              ? { email: values.identifier, password: values.password }
              : {
                  phone: values.identifier,
                  password: values.password,
                  ...(registering ? { name: values.name } : {}),
                };
            const endpoint = admin
              ? API_ENDPOINTS.auth.adminSignIn
              : registering
                ? API_ENDPOINTS.auth.register
                : API_ENDPOINTS.auth.signIn;
            remember(await request<SignInResult>(endpoint, { body }));
            router.replace(destination);
          } catch (e) {
            setError(e);
          }
        })}
      >
        <TextField
          {...inputProps('identifier')}
          label={t(admin ? 'email' : 'phone')}
          type={admin ? 'email' : 'tel'}
          autoComplete="username"
          error={!!errors.identifier}
          helperText={errors.identifier?.message}
        />
        {registering && (
          <TextField
            {...inputProps('name')}
            label={t('name')}
            autoComplete="name"
            error={!!errors.name}
            helperText={errors.name?.message}
          />
        )}
        <TextField
          {...inputProps('password')}
          label={t('password')}
          type="password"
          autoComplete={registering ? 'new-password' : 'current-password'}
          error={!!errors.password}
          helperText={errors.password?.message}
        />
        <Button type="submit" variant="contained" disabled={isSubmitting}>
          {t(mode)}
        </Button>
        {!!error && <Feedback error={error} />}
        {!admin && (
          <Link
            href={(registering ? '/sign-in' : '/sign-up') + (from === 'cart' ? '?from=cart' : '')}
          >
            {t(registering ? 'signIn' : 'registerLink')}
          </Link>
        )}
      </form>
    </section>
  );
}
