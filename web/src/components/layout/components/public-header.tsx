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
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useNotifications } from '@/hooks/use-notifications'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { DEFAULT_LOGO } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { defaultTopNavLinks } from '../config/top-nav.config'
import type { TopNavLink } from '../types'
import { HeaderLogo } from './header-logo'
import { NavLinkItem } from './nav-link-item'

const AUTH_PROMPT_SECONDS = 5

type AuthPromptTarget = {
  title: string
  href: string
}

export interface PublicHeaderProps {
  navLinks?: TopNavLink[]
  mobileLinks?: TopNavLink[]
  navContent?: React.ReactNode
  showThemeSwitch?: boolean
  showLanguageSwitcher?: boolean
  logo?: React.ReactNode
  siteName?: string
  homeUrl?: string
  leftContent?: React.ReactNode
  rightContent?: React.ReactNode
  showNavigation?: boolean
  activeSectionHref?: string
  showAuthButtons?: boolean
  showNotifications?: boolean
  className?: string
  containerClassName?: string
  scrollContainerRef?: React.RefObject<HTMLElement | null>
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
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileMenuId = useId()
  const mobileToggle = useRef<HTMLButtonElement>(null)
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
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  const user = auth.user
  const isAuthenticated = !!user
  const displaySiteName = customSiteName || systemName
  const configuredLinks =
    dynamicLinks.length > 0
      ? dynamicLinks
      : navLinks.map((link) => ({ ...link, title: t(link.title) }))
  const links = props.showNavigation === false ? [] : configuredLinks
  const showMenuAction =
    showAuthButtons &&
    (!isAuthenticated || !links.some((link) => link.href === '/dashboard'))
  const hasMobileMenu = links.length > 0 || showMenuAction

  let logoContent: ReactNode = (
    <HeaderLogo
      src={systemLogo}
      alt=''
      loading={loading}
      logoLoaded={logoLoaded}
      className={cn(
        'size-full rounded-none object-contain',
        // Compensate for transparent padding in the bundled mark only.
        systemLogo === DEFAULT_LOGO && 'scale-115'
      )}
    />
  )
  if (customLogo) logoContent = customLogo
  if (loading) logoContent = <Skeleton className='size-full rounded-full' />

  let authContent = (
    <Button
      size='sm'
      className='h-8 px-3.5 text-xs font-medium'
      render={<Link to='/sign-in' />}
    >
      {t('Sign in')}
    </Button>
  )
  if (isAuthenticated) authContent = <ProfileDropdown />
  if (loading) authContent = <Skeleton className='rounded-control h-8 w-20' />

  useEffect(() => {
    const container = props.scrollContainerRef?.current
    const scrolledViewports = new Set<HTMLElement>()
    if (container) {
      for (const element of [
        container,
        ...container.querySelectorAll<HTMLElement>('*'),
      ]) {
        if (element.scrollTop > 0) scrolledViewports.add(element)
      }
    }
    // A custom scroll root stays covered until all of its vertically scrolled
    // viewports return to the top; a horizontal scroll must not clear it.
    const onScroll = (event?: Event) => {
      if (!container) {
        setScrolled(window.scrollY > 0)
        return
      }
      if (event?.target instanceof HTMLElement) {
        const viewport = event.target
        if (viewport.scrollTop > 0) scrolledViewports.add(viewport)
        else scrolledViewports.delete(viewport)
      }
      for (const viewport of scrolledViewports) {
        if (!container.contains(viewport) || viewport.scrollTop <= 0) {
          scrolledViewports.delete(viewport)
        }
      }
      setScrolled(scrolledViewports.size > 0)
    }
    onScroll()
    const target = container ?? window
    target.addEventListener('scroll', onScroll, {
      passive: true,
      capture: !!container,
    })
    // Route transitions can replace a scrolled viewport without a scroll event.
    const observer = container ? new MutationObserver(() => onScroll()) : null
    if (container) {
      observer?.observe(container, { childList: true, subtree: true })
    }
    return () => {
      target.removeEventListener('scroll', onScroll, !!container)
      observer?.disconnect()
    }
  }, [props.scrollContainerRef])

  useEffect(() => {
    if (!mobileOpen) return
    if (isDesktop || !hasMobileMenu) {
      setMobileOpen(false)
      return
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setMobileOpen(false)
      mobileToggle.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [hasMobileMenu, isDesktop, mobileOpen])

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

      if (link.requiresAuth) {
        event.preventDefault()
        if (closeMobile) {
          setMobileOpen(false)
        }
        setAuthPromptSecondsLeft(AUTH_PROMPT_SECONDS)
        setAuthPromptTarget({
          title: link.title,
          href: link.href,
        })
        return
      }

      if (closeMobile) {
        setMobileOpen(false)
      }
    },
    []
  )

  return (
    <>
      <Collapsible
        render={<header />}
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        onBlur={(event) => {
          const next = event.relatedTarget
          if (next && !event.currentTarget.contains(next)) setMobileOpen(false)
        }}
        className={cn(
          'fixed inset-x-0 top-0 z-50 h-16 border-b motion-safe:transition-colors motion-safe:ease-out',
          scrolled || mobileOpen
            ? 'border-rule bg-paper'
            : 'border-transparent bg-transparent',
          props.className
        )}
      >
        <div
          className={cn(
            'mx-auto h-full max-w-7xl px-4 max-[22rem]:px-3 md:px-6',
            props.containerClassName
          )}
        >
          <nav
            className='flex h-full items-center gap-2 max-[22rem]:gap-1 lg:gap-5'
            onFocus={(event) => {
              if (mobileOpen && event.target !== mobileToggle.current) {
                setMobileOpen(false)
              }
            }}
          >
            {props.leftContent}
            {/* Logo */}
            <Link
              to={homeUrl}
              aria-label={displaySiteName}
              className='focus-visible:outline-ring flex min-h-9 min-w-0 items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2'
            >
              <div className='size-masthead-icon flex shrink-0 items-center justify-center [&>*]:max-h-full [&>*]:max-w-full'>
                {logoContent}
              </div>
              <span
                className='max-w-48 truncate font-serif text-lg leading-none font-semibold lg:text-xl'
                title={displaySiteName}
              >
                {loading ? <Skeleton className='h-4 w-16' /> : displaySiteName}
              </span>
            </Link>

            {/* Desktop nav */}
            {links.length > 0 && (
              <div className='border-rule hidden min-w-0 items-center gap-x-4 border-s ps-5 lg:flex'>
                {links.map((link) => (
                  <NavLinkItem
                    key={`${link.title}:${link.href}`}
                    link={link}
                    currentSection={link.href === props.activeSectionHref}
                    onClick={(event) => handleNavLinkClick(event, link)}
                    className='focus-visible:outline-ring aria-[current]:text-foreground min-w-0 truncate py-2 text-sm font-medium decoration-1 underline-offset-[6px] hover:underline focus-visible:outline-2 aria-[current]:underline aria-[current]:decoration-2'
                  />
                ))}
              </div>
            )}

            <div className='ms-auto hidden shrink-0 items-center gap-0.5 lg:flex'>
              {showLanguageSwitcher && <LanguageSwitcher />}
              {showThemeSwitch && <ThemeSwitch />}
              {showNotifications && isDesktop && (
                <NotificationPopover
                  open={notifications.popoverOpen}
                  onOpenChange={notifications.setPopoverOpen}
                  unreadCount={notifications.unreadCount}
                  activeTab={notifications.activeTab}
                  onTabChange={notifications.setActiveTab}
                  notice={notifications.notice}
                  announcements={notifications.announcements}
                  loading={notifications.loading}
                />
              )}

              {showAuthButtons && (
                <>
                  <div aria-hidden='true' className='bg-rule mx-2 h-4 w-px' />
                  {authContent}
                </>
              )}
            </div>

            {/* Mobile: compact actions + hamburger */}
            <div className='ms-auto flex shrink-0 items-center gap-1 max-[22rem]:gap-0 lg:hidden'>
              {showLanguageSwitcher && <LanguageSwitcher />}
              {showThemeSwitch && <ThemeSwitch />}
              {showNotifications && !isDesktop && (
                <NotificationPopover
                  open={notifications.popoverOpen}
                  onOpenChange={notifications.setPopoverOpen}
                  unreadCount={notifications.unreadCount}
                  activeTab={notifications.activeTab}
                  onTabChange={notifications.setActiveTab}
                  notice={notifications.notice}
                  announcements={notifications.announcements}
                  loading={notifications.loading}
                />
              )}
              {showAuthButtons && !loading && isAuthenticated && (
                <ProfileDropdown />
              )}
              {hasMobileMenu && (
                <CollapsibleTrigger
                  render={<Button variant='ghost' size='icon-lg' />}
                  ref={mobileToggle}
                  aria-controls={mobileMenuId}
                  aria-label={t('Toggle navigation menu')}
                >
                  <span aria-hidden='true' className='masthead-menu-icon'>
                    <span>
                      <Menu className='size-masthead-icon' />
                    </span>
                    <span>
                      <X className='size-masthead-icon' />
                    </span>
                  </span>
                </CollapsibleTrigger>
              )}
            </div>
          </nav>
        </div>
        <button
          data-slot='masthead-backdrop'
          type='button'
          tabIndex={-1}
          aria-label={t('Close')}
          aria-hidden={!mobileOpen}
          inert={!mobileOpen}
          onClick={() => {
            setMobileOpen(false)
            mobileToggle.current?.focus({ preventScroll: true })
          }}
          className={cn(
            'fixed inset-x-0 top-16 bottom-0 cursor-default! bg-black/15 motion-safe:transition-opacity motion-safe:duration-150 lg:hidden',
            !mobileOpen && 'pointer-events-none opacity-0'
          )}
        />
        <CollapsibleContent
          id={mobileMenuId}
          keepMounted
          inert={!mobileOpen}
          className='masthead-directory border-rule bg-paper fixed inset-x-0 top-16 max-h-[calc(100dvh---spacing(16))] overflow-y-auto overscroll-contain border-b lg:hidden'
        >
          <nav
            aria-labelledby={`${mobileMenuId}-title`}
            className='mx-auto max-w-7xl px-4 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-[22rem]:px-3 md:px-6'
          >
            <h2
              id={`${mobileMenuId}-title`}
              className='text-muted-foreground mb-3 text-xs font-medium tracking-wide'
            >
              {t('Header navigation')}
            </h2>
            <ul className='grid gap-x-5 min-[23rem]:grid-cols-2 sm:gap-x-8'>
              {links.map((link, index) => (
                <li
                  key={`${link.title}:${link.href}`}
                  className='border-rule min-w-0 border-t'
                >
                  <NavLinkItem
                    link={link}
                    currentSection={link.href === props.activeSectionHref}
                    onClick={(event) => handleNavLinkClick(event, link, true)}
                    className='group/index text-foreground focus-visible:outline-ring flex h-full min-h-12 items-center gap-2.5 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current]:font-semibold'
                  >
                    <span
                      aria-hidden='true'
                      className='text-muted-foreground font-mono text-[0.6875rem] tabular-nums'
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className='min-w-0 flex-1 font-serif text-base leading-snug wrap-anywhere underline-offset-4 group-hover/index:underline'>
                      {link.title}
                    </span>
                    {link.external ? (
                      <ArrowUpRight
                        aria-hidden='true'
                        className='size-3.5 shrink-0'
                      />
                    ) : (
                      <span
                        aria-hidden='true'
                        className='bg-foreground hidden size-1.5 shrink-0 rounded-full group-aria-[current]/index:block'
                      />
                    )}
                  </NavLinkItem>
                </li>
              ))}
            </ul>
            {showMenuAction && (
              <div className='border-rule flex justify-end border-t'>
                <Button
                  variant='link'
                  className='min-h-11 px-0'
                  render={
                    <Link to={isAuthenticated ? '/dashboard' : '/sign-in'} />
                  }
                  onClick={() => setMobileOpen(false)}
                >
                  {isAuthenticated ? t('Go to Dashboard') : t('Sign in')}
                  <ArrowRight aria-hidden='true' />
                </Button>
              </div>
            )}
          </nav>
        </CollapsibleContent>
      </Collapsible>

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
        <div className='bg-muted/40 text-muted-foreground rounded-control px-3 py-2 text-sm'>
          {t('Redirecting to sign in in {{seconds}} seconds.', {
            seconds: authPromptSecondsLeft,
          })}
        </div>
      </Dialog>
    </>
  )
}
