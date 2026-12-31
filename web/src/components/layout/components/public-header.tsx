/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Menu } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NotificationPopover } from '@/components/notification-popover'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import { normalizeHref } from '../lib/url-utils'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'
import { useHeaderNavigationMotion } from './use-navigation-motion'

const AUTH_PROMPT_SECONDS = 5

type AuthPromptTarget = {
  title: string
  href: string
}

export interface PublicHeaderProps {
  activeHref?: string
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  mobileMenu?: {
    render: (siteNavigation: ReactNode) => ReactNode
    search: ReactNode
    onNavigate: () => void
  }
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
  containerClassName?: string
}

export function PublicHeader(props: PublicHeaderProps) {
  const {
    navLinks = defaultTopNavLinks,
    showThemeSwitch = true,
    showLanguageSwitcher = true,
    logo: customLogo,
    siteName: customSiteName,
    homeUrl = '/',
    showAuthButtons = true,
    showNotifications = true,
  } = props

  const { t } = useTranslation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authPromptTarget, setAuthPromptTarget] =
    useState<AuthPromptTarget | null>(null)
  const [authPromptSecondsLeft, setAuthPromptSecondsLeft] =
    useState(AUTH_PROMPT_SECONDS)
  const { auth } = useAuthStore()
  const {
    systemName,
    logo: systemLogo,
    loading,
    logoLoaded,
  } = useSystemConfig()
  const dynamicLinks = useTopNavLinks()
  const notifications = useNotifications()
  const navRef = useRef<HTMLElement>(null)
  const linksRef = useRef<HTMLDivElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  const narrow = useMediaQuery('(max-width: 1023px)')
  const [crowded, setCrowded] = useState(false)
  const compact = narrow || crowded
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const configuredLinks =
    dynamicLinks.length > 0
      ? dynamicLinks
      : navLinks.map((link) => ({ ...link, title: t(link.title) }))
  const links = props.showNavigation === false ? [] : configuredLinks
  const activeHref = props.activeHref ?? normalizeHref(pathname)
  const activeLink = links.find((link) => {
    if (link.external) return false
    const href = normalizeHref(link.href)
    return (
      href === activeHref || (href !== '/' && activeHref.startsWith(`${href}/`))
    )
  })

  useHeaderNavigationMotion(linksRef, compact ? undefined : activeLink?.href)

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      loading={loading}
      logoLoaded={logoLoaded}
      alt=''
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-7 shrink-0 rounded-lg' />

  let authContent = (
    <Button
      size='sm'
      className='rounded-control h-9 px-3.5 text-xs font-medium'
      render={<Link to='/sign-in' />}
    >
      {t('Sign in')}
    </Button>
  )
  if (isAuthenticated) authContent = <ProfileDropdown />
  if (loading) authContent = <Skeleton className='rounded-control h-9 w-20' />

  useLayoutEffect(() => {
    const nav = navRef.current
    const center = linksRef.current
    const actions = actionsRef.current
    if (!nav || !center || !actions || narrow) return

    // A centered row needs equal room on both sides. Keep the natural link
    // width measurable even when the navigation has moved into the dialog.
    const measure = () => {
      const style = getComputedStyle(nav)
      const inset = Number.parseFloat(style.paddingLeft) || 0
      const gap = Number.parseFloat(style.columnGap) || 0
      const brandMin =
        9 *
        (Number.parseFloat(
          getComputedStyle(document.documentElement).fontSize
        ) || 16)
      const sideWidth = Math.max(
        brandMin,
        actions.getBoundingClientRect().width
      )
      const required =
        center.getBoundingClientRect().width + 2 * (inset + sideWidth + gap)
      const width = nav.getBoundingClientRect().width
      setCrowded(width > 0 && width < required)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    observer.observe(center)
    observer.observe(actions)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [narrow])

  // Close the mobile dialog before committing the desktop navigation.
  if (!compact && mobileOpen) setMobileOpen(false)

  useEffect(() => {
    if (!authPromptTarget) return

    const intervalId = window.setInterval(() => {
      setAuthPromptSecondsLeft((seconds) => Math.max(seconds - 1, 0))
    }, 1000)

    const timeoutId = window.setTimeout(() => {
      const redirect = authPromptTarget.href
      setAuthPromptTarget(null)
      navigate({ to: '/sign-in', search: { redirect } })
    }, AUTH_PROMPT_SECONDS * 1000)

    return () => {
      window.clearInterval(intervalId)
      window.clearTimeout(timeoutId)
    }
  }, [authPromptTarget, navigate])

  const closeAuthPrompt = useCallback(() => {
    setAuthPromptTarget(null)
    setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
  }, [])

  const navigateToSignIn = useCallback(() => {
    const redirect = authPromptTarget?.href || '/'
    setAuthPromptTarget(null)
    navigate({ to: '/sign-in', search: { redirect } })
  }, [authPromptTarget?.href, navigate])

  const onMenuNavigate = props.mobileMenu?.onNavigate
  const handleNavLinkClick = useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      link: TopNavLink,
      closeMobile = false
    ) => {
      if (link.disabled) {
        event.preventDefault()
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
        onMenuNavigate?.()
      }
      if (link.requiresAuth) {
        event.preventDefault()
        setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
        setAuthPromptTarget({
          title: link.title,
          href: link.href,
        })
        return
      }
    },
    [onMenuNavigate]
  )

  const menuLinks = (
    <nav
      data-slot='header-menu-links'
      aria-label={t('Navigation links')}
      className={
        props.mobileMenu
          ? 'flex flex-wrap gap-x-1'
          : 'flex min-w-0 flex-col gap-1'
      }
    >
      {links.map((link) => {
        const isActive = link === activeLink
        const linkClassName = cn(
          'flex min-w-0 items-center gap-3 rounded-control font-medium tracking-tight wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring',
          props.mobileMenu ? 'min-h-11 px-2.5 text-sm' : 'px-4 py-3 text-base',
          isActive
            ? 'bg-accent text-accent-foreground'
            : 'text-muted-foreground hover:bg-muted',
          link.disabled && 'pointer-events-none opacity-50'
        )
        if (link.external) {
          return (
            <a
              key={`${link.title}:${link.href}`}
              href={link.href}
              target='_blank'
              rel='noopener noreferrer'
              aria-disabled={link.disabled}
              tabIndex={link.disabled ? -1 : undefined}
              onClick={(event) => handleNavLinkClick(event, link, true)}
              className={linkClassName}
            >
              {link.title}
            </a>
          )
        }
        return (
          <Link
            key={`${link.title}:${link.href}`}
            to={link.href}
            disabled={link.disabled}
            aria-current={isActive ? 'location' : undefined}
            onClick={(event) => handleNavLinkClick(event, link, true)}
            className={linkClassName}
          >
            {link.title}
          </Link>
        )
      })}
    </nav>
  )
  const preferences = (
    <>
      {showLanguageSwitcher && <LanguageSwitcher />}
      {showThemeSwitch && <ThemeSwitch />}
    </>
  )

  return (
    <>
      <header
        data-slot='site-header'
        data-console-mobile={props.mobileMenu ? true : undefined}
        className={cn(
          'pointer-events-none bg-background fixed inset-x-0 top-0 z-50 pb-3 md:pb-4',
          props.className
        )}
      >
        <div
          className={cn(
            'pointer-events-auto mx-auto max-w-7xl px-4 pt-3 md:px-6 md:pt-4 xl:px-8',
            props.containerClassName
          )}
        >
          <nav
            ref={navRef}
            className={cn(
              'bg-card rounded-shell shadow-panel relative grid h-14 items-center gap-2 px-3 md:h-16 md:px-4',
              compact
                ? 'grid-cols-[minmax(0,1fr)_auto] overflow-clip'
                : 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
            )}
          >
            <div className='@container/system-brand flex min-w-0 items-center gap-1'>
              {props.mobileMenu?.render(
                <div className='rounded-tile bg-muted w-full px-2 pb-1'>
                  <div className='flex items-center justify-between gap-1 ps-3'>
                    <span className='text-muted-foreground text-sm font-semibold'>
                      {t('Navigation links')}
                    </span>
                    <div className='flex shrink-0 [&>button]:size-11'>
                      {preferences}
                    </div>
                  </div>
                  {menuLinks}
                </div>
              )}
              {props.leftContent}
              <Link
                to={homeUrl}
                aria-label={loading ? t('Home') : undefined}
                className='site-brand group rounded-tile focus-visible:ring-ring flex min-h-11 min-w-0 items-center gap-2.5 font-semibold no-underline outline-none focus-visible:ring-2'
              >
                {logoContent}
                <span
                  className='max-w-48 truncate text-sm font-semibold tracking-tight'
                  title={displaySiteName}
                >
                  {loading ? (
                    <Skeleton className='h-4 w-16' />
                  ) : (
                    displaySiteName
                  )}
                </span>
              </Link>
            </div>

            {/* Desktop nav */}
            <div
              ref={linksRef}
              data-slot='header-links'
              aria-hidden={compact || undefined}
              inert={compact}
              className={cn(
                'flex w-max items-center justify-self-center gap-1',
                compact && 'invisible absolute pointer-events-none'
              )}
            >
              {links.map((link) => {
                const isActive = link === activeLink
                if (link.external) {
                  return (
                    <a
                      key={`${link.title}:${link.href}`}
                      href={link.href}
                      title={link.title}
                      target='_blank'
                      rel='noopener noreferrer'
                      aria-disabled={link.disabled}
                      tabIndex={link.disabled ? -1 : undefined}
                      onClick={(event) => handleNavLinkClick(event, link)}
                      className={cn(
                        'text-muted-foreground hover:bg-muted hover:text-foreground shrink-0 whitespace-nowrap rounded-control px-3 py-1.5 text-sm font-medium',
                        link.disabled && 'pointer-events-none opacity-50'
                      )}
                    >
                      {link.title}
                    </a>
                  )
                }
                return (
                  <Link
                    key={`${link.title}:${link.href}`}
                    to={link.href}
                    title={link.title}
                    disabled={link.disabled}
                    data-active={isActive ? '' : undefined}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={(event) => handleNavLinkClick(event, link)}
                    className={cn(
                      'shrink-0 whitespace-nowrap rounded-control px-3 py-1.5 text-sm font-medium',
                      isActive
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      link.disabled && 'pointer-events-none opacity-50'
                    )}
                  >
                    {link.title}
                  </Link>
                )
              })}
            </div>
            <div className='flex shrink-0 items-center gap-1 justify-self-end'>
              <div
                data-slot='header-actions'
                ref={actionsRef}
                className='flex w-max items-center gap-1'
              >
                {props.mobileMenu ? props.mobileMenu.search : preferences}
                {showNotifications && (
                  <NotificationPopover
                    open={notifications.popoverOpen}
                    onOpenChange={notifications.setPopoverOpen}
                    unreadCount={notifications.unreadCount}
                    error={notifications.error}
                    unreadNoticeCount={notifications.unreadNoticeCount}
                    unreadAnnouncementsCount={
                      notifications.unreadAnnouncementsCount
                    }
                    activeTab={notifications.activeTab}
                    onTabChange={notifications.setActiveTab}
                    notice={notifications.notice}
                    announcements={notifications.announcements}
                    loading={notifications.loading}
                  />
                )}

                {showAuthButtons &&
                  (!narrow || (isAuthenticated && !loading)) &&
                  authContent}
                {props.rightContent}
              </div>
              {!props.mobileMenu && (
                <div hidden={!compact}>
                  <Dialog
                    open={mobileOpen}
                    onOpenChange={setMobileOpen}
                    title={t('Navigation links')}
                    contentClassName='sm:max-w-sm'
                    headerClassName='pr-8'
                    trigger={
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-lg'
                        aria-label={t('Toggle navigation menu')}
                      >
                        <Menu className='size-4.5' aria-hidden='true' />
                      </Button>
                    }
                    footer={
                      showAuthButtons && (
                        <Button
                          className='h-10 w-full'
                          render={
                            <Link
                              to={isAuthenticated ? '/dashboard' : '/sign-in'}
                            />
                          }
                          onClick={() => setMobileOpen(false)}
                        >
                          {isAuthenticated
                            ? t('Go to Dashboard')
                            : t('Sign in')}
                        </Button>
                      )
                    }
                  >
                    {menuLinks}
                  </Dialog>
                </div>
              )}
            </div>
          </nav>
        </div>
      </header>

      <Dialog
        open={!!authPromptTarget}
        onOpenChange={(open) => {
          if (!open) {
            closeAuthPrompt()
          }
        }}
        title={t('Sign in required')}
        description={t('Please sign in to view {{module}}.', {
          module: authPromptTarget?.title || '',
        })}
        contentClassName='sm:max-w-md'
        contentHeight='auto'
        footer={
          <>
            <Button variant='outline' onClick={closeAuthPrompt}>
              {t('Cancel')}
            </Button>
            <Button onClick={navigateToSignIn}>{t('Sign in now')}</Button>
          </>
        }
      >
        <div className='bg-muted/40 text-muted-foreground rounded-lg px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
