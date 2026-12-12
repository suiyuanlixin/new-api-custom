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
import type { TFunction } from 'i18next'

import { DEFAULT_SYSTEM_NAME } from '@/lib/constants'

import type { DocsPage } from './search'

export type DocumentationSection = {
  id: string
  statusCode?: string
  title: string
  paragraphs: string[]
  steps: string[]
  keywords?: string
  extra?:
    | 'guides'
    | 'management-auth'
    | 'endpoints'
    | 'example'
    | 'prepare'
    | 'provider'
    | 'troubleshoot'
    | 'protocol'
  cards?: { title: string; to: string; description: string }[]
}
export type DocumentationPage = {
  id: DocsPage
  title: string
  group: string
  intro: string
  note?: string
  sections: DocumentationSection[]
}
export function getDocumentation(
  t: TFunction,
  systemName = DEFAULT_SYSTEM_NAME
): DocumentationPage[] {
  const siteName = systemName.trim() || DEFAULT_SYSTEM_NAME
  return [
    {
      id: 'features',
      title: t('{{systemName}} feature guide', { systemName: siteName }),
      group: t('Getting started'),
      intro: t(
        '{{systemName}} brings model access, API keys, usage, and account management together. Start with a key, choose an available model, and connect the client you already use.',
        { systemName: siteName }
      ),
      sections: [
        {
          id: 'first-connection',
          title: t('Your first connection'),
          paragraphs: [],
          steps: [
            t(
              'Create an account and sign in, then check that your account has available quota.'
            ),
            t('Create an API key and choose a model in Model Square.'),
            t(
              'Follow the ChatGPT, Claude Code, or Agent setup guide, then verify your first request in Usage Logs.'
            ),
          ],
          extra: undefined,
        },
        {
          id: 'console',
          title: t('Explore the console'),
          paragraphs: [],
          steps: [],
          extra: undefined,
          cards: [
            {
              title: t('API Keys'),
              to: '/keys',
              description: t(
                'Create a separate API key for each application. Set its group, quota, expiration, and model restrictions, and revoke keys you no longer use.'
              ),
            },
            {
              title: t('Model Square'),
              to: '/pricing',
              description: t(
                'Find available models, supported API protocols, and current prices. Copy the exact model ID and check the pricing for your group before connecting a client.'
              ),
            },
            {
              title: t('Wallet'),
              to: '/wallet',
              description: t(
                'Review your balance and the recharge or subscription options available on this site. Available payment methods and offers depend on the site configuration.'
              ),
            },
            {
              title: t('Usage Logs'),
              to: '/usage-logs',
              description: t(
                'Inspect requests by time, model, and API key. Use the result and usage details to troubleshoot errors and understand consumption.'
              ),
            },
            {
              title: t('Channel Status'),
              to: '/channel-status',
              description: t(
                'Check published channel availability before troubleshooting your client. The status page is a reference; actual availability also depends on your key’s group and model access.'
              ),
            },
            {
              title: t('Security & Access'),
              to: '/security',
              description: t(
                'Manage account security, sessions, and access tokens. Use a scoped access token for management API automation and an API key for model requests.'
              ),
            },
          ],
        },
        {
          id: 'setup',
          title: t('Choose a setup guide'),
          paragraphs: [
            t(
              'Use CC Switch for ChatGPT / Codex and Claude Code. For other Agents with a built-in provider settings screen, follow the unified Agent guide.'
            ),
          ],
          steps: [],
          extra: 'guides',
        },
      ],
    },
    {
      id: 'management-api',
      title: t('Management API documentation'),
      group: t('Getting started'),
      intro: t(
        'Use the management API to automate account queries, API key management, and usage reporting. Management endpoints use /api; model inference endpoints use /v1.'
      ),
      sections: [
        {
          id: 'authentication',
          title: t('Authentication and permissions'),
          paragraphs: [
            t(
              'In Console → Security & Access → Access tokens, create a token with an expiration and only the permissions your script needs. Copy it when it is created and store it securely.'
            ),
            t(
              'Send the access token in the Authorization: Bearer header over HTTPS. A model API key cannot replace a management access token. A token cannot exceed its owner’s permissions.'
            ),
          ],
          steps: [],
          extra: 'management-auth',
        },
        {
          id: 'endpoints',
          title: t('Common endpoints'),
          paragraphs: [
            t(
              'For paginated key and usage lists, use p for the page number and page_size for the page size. Replace :id with the target key ID. Create and update operations require a JSON body and Content-Type: application/json.'
            ),
          ],
          steps: [],
          extra: 'endpoints',
          keywords:
            '/api/user/self /api/user/models /api/token/ /api/token/:id /api/log/self /api/log/self/stat GET POST PUT DELETE profile:read api_key:read api_key:write usage:read',
        },
        {
          id: 'example',
          title: t('Example: read your profile'),
          paragraphs: [
            t(
              'This example reads a management access token from an environment variable. Set OMNIROUTER_ACCESS_TOKEN in your local environment before running it; never put a real token into shared code.'
            ),
          ],
          steps: [],
          extra: 'example',
        },
        {
          id: 'responses',
          title: t('Responses and errors'),
          paragraphs: [
            t(
              'Check both the HTTP status and the JSON success field. A successful management response usually contains success, message, and data. An HTTP 200 response with success: false is still a failed operation.'
            ),
            t(
              'For 401, check token validity and expiration. For 403, check the required scope and account permissions. For 429, reduce request frequency and retry with backoff. Never retry a write blindly after an uncertain result.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
      ],
    },
    {
      id: 'workspaces',
      title: t('Team workspace guide'),
      group: t('Console guides'),
      intro: t(
        'A team has its own wallet, API keys, and usage records. Use the workspace switcher to check whether you are acting in your personal account or in a team.'
      ),
      note: t(
        'Your site must enable team workspaces, and team API requests require a separate relay setting. When team relay is enabled, it supports Chat Completions, Embeddings, and the generic task API. A personal management access token cannot manage a team.'
      ),
      sections: [
        {
          id: 'join',
          title: t('Create or join a team'),
          paragraphs: [],
          steps: [
            t(
              'Open Workspaces in the console sidebar. Select Create team to start one, or accept an invitation there. With an invite link, sign in and request to join; a team manager must approve the request.'
            ),
            t(
              'Select the team to enter it, or select Personal to return to your own keys, logs, and wallet.'
            ),
          ],
          cards: [
            {
              title: t('Workspaces'),
              to: '/workspaces',
              description: t('Switch workspace'),
            },
          ],
        },
        {
          id: 'wallet',
          title: t('Wallet transfers'),
          paragraphs: [
            t(
              'In the team Wallet, the owner can use From personal wallet to fund the team or To personal wallet to withdraw available funds. Team keys charge the team wallet, not the owner’s personal wallet.'
            ),
          ],
          steps: [],
        },
        {
          id: 'members',
          title: t('Team members'),
          paragraphs: [
            t(
              'In Team members, an authorized manager can invite users and edit member allowances. The owner can restrict an administrator’s ability to manage members or view all usage logs. Members without that log permission see only their own requests.'
            ),
          ],
          steps: [],
        },
        {
          id: 'team-keys',
          title: t('Team API keys'),
          paragraphs: [
            t(
              'Switch into the team before opening API Keys or Usage Logs. Only the team owner can create or manage team API keys. If a request is denied, check the team balance, your allowance, and the key’s group and limits.'
            ),
            t(
              'Use Who can use this key to choose which members get access. The owner always has access. Each selected member gets a separate credential.'
            ),
          ],
          steps: [],
        },
        {
          id: 'ownership',
          title: t('Team ownership'),
          paragraphs: [
            t(
              'In Team settings, the owner can transfer ownership to another active member or dissolve the team.'
            ),
            t(
              'The selected member must accept within 24 hours. The former owner’s copies of team API keys stop working after the transfer; their personal API keys are unaffected.'
            ),
            t(
              'Permanently close this workspace and return its remaining balance to your personal wallet.'
            ),
            t(
              'This cannot be undone. Team API keys and invitations will stop working.'
            ),
          ],
          steps: [],
        },
      ],
    },
    {
      id: 'routing',
      title: t('API key routing and pricing'),
      group: t('Console guides'),
      intro: t(
        'Choose a routing group that serves your model, then compare the prices for the groups your key can actually use.'
      ),
      sections: [
        {
          id: 'key-group',
          title: t('Choose an API key group'),
          paragraphs: [
            t(
              'Open API Keys and create or edit a key. Choose a Group, then set the expiration, quota, and model limits as needed. When a group has published monitoring data, review its status and heartbeat history before selecting it.'
            ),
          ],
          steps: [],
          cards: [
            {
              title: t('API Keys'),
              to: '/keys',
              description: t(
                'Create a separate API key for each application. Set its group, quota, expiration, and model restrictions, and revoke keys you no longer use.'
              ),
            },
          ],
        },
        {
          id: 'auto-order',
          title: t('Auto group order'),
          paragraphs: [
            t(
              'If Auto is available, select it to inherit the site’s group order. Add, remove, or reorder groups to set an order for this key only. Use Restore global Auto to inherit the site’s order again.'
            ),
          ],
          steps: [],
        },
        {
          id: 'cross-group-retry',
          title: t('Cross-group retry'),
          paragraphs: [
            t(
              'When enabled, if channels in the current group fail, it will try channels in the next group in order.'
            ),
          ],
          steps: [],
        },
        {
          id: 'compare',
          title: t('Model comparison'),
          paragraphs: [
            t(
              'Open Model Square, then Model comparison. Select a model and a group on each side. Use the same group for a like-for-like comparison, and use the token estimator to compare a sample workload. It is an estimate, not the final charge.'
            ),
            t(
              'Best available price uses the lowest group price for each model. The selected groups may differ.'
            ),
          ],
          steps: [],
          cards: [
            {
              title: t('Model comparison'),
              to: '/pricing/compare',
              description: t(
                'Select a group and model on each side to compare prices.'
              ),
            },
          ],
        },
      ],
    },
    {
      id: 'support',
      title: t('Troubleshooting and support'),
      group: t('Console guides'),
      intro: t(
        'Start with the client error, then use the request log and channel status to narrow down the cause before opening a ticket.'
      ),
      sections: [
        {
          id: 'request-log',
          title: t('Find a request in Usage Logs'),
          paragraphs: [
            t(
              'Use the same workspace as the API key. Filter Usage Logs by time, key, model, or request ID. If your client exposes response headers, copy X-Oneapi-Request-Id to find the request. For an asynchronous task, also check Task Logs for its status.'
            ),
          ],
          steps: [],
          cards: [
            {
              title: t('Usage Logs'),
              to: '/usage-logs',
              description: t(
                'Inspect requests by time, model, and API key. Use the result and usage details to troubleshoot errors and understand consumption.'
              ),
            },
          ],
        },
        {
          id: 'channel-status',
          title: t('Channel Status'),
          paragraphs: [
            t(
              'Filter Channel Status by group or status. Check the heartbeat history on a monitor card to see when failures started. A healthy probe does not guarantee that a particular key, model, or request will work; missing monitor data does not mean the group is down.'
            ),
          ],
          steps: [],
          cards: [
            {
              title: t('Channel Status'),
              to: '/channel-status',
              description: t(
                'Check published channel availability before troubleshooting your client. The status page is a reference; actual availability also depends on your key’s group and model access.'
              ),
            },
          ],
        },
        {
          id: 'tickets',
          title: t('Support tickets'),
          paragraphs: [
            t(
              'Open My tickets in the personal workspace, or Team tickets in the affected team. Team owners and administrators can see team tickets; regular members see only tickets they submitted. Use the same ticket for follow-up replies.'
            ),
          ],
          steps: [
            t(
              'Select Create ticket and include the request ID, time, model, and a redacted error message. Remove API keys, passwords, and private data from both the message and any screenshots.'
            ),
            t('PNG or JPEG · up to 3 screenshots · 3 MiB each'),
            t(
              'Close the ticket when the issue is resolved. Closed tickets keep their history but no longer accept replies.'
            ),
          ],
          cards: [
            {
              title: t('My tickets'),
              to: '/tickets',
              description: t(
                'Your conversations with support will appear here.'
              ),
            },
          ],
        },
      ],
    },
    {
      id: 'chatgpt',
      title: t('ChatGPT setup'),
      group: t('Setup guides'),
      intro: t(
        'Use CC Switch to save {{systemName}} as a provider, switch configurations, and connect your coding assistant without editing configuration files by hand.',
        { systemName: siteName }
      ),
      note: t(
        'This guide configures the Codex client through the Codex tab in CC Switch. It does not change the provider used by conversations on chatgpt.com.'
      ),
      sections: [
        {
          id: 'prepare',
          title: t('Prepare your client and API key'),
          paragraphs: [],
          steps: [
            t(
              'Install CC Switch from its official website, then install or update {{client}} using the client’s official instructions.',
              { client: 'Codex' }
            ),
            t(
              'Sign in to {{systemName}}, open API Keys, and create a key for this client. Check its group, available quota, expiration, and model restrictions.',
              { systemName: siteName }
            ),
            t(
              'Open Model Square and copy an exact model ID that your key can access. Use a model that supports the client’s API protocol.'
            ),
          ],
          extra: 'prepare',
        },
        {
          id: 'provider',
          title: t('Add {{systemName}} in CC Switch', { systemName: siteName }),
          paragraphs: [
            t(
              'The Codex API URL includes /v1. Do not append /responses to this field.'
            ),
          ],
          steps: [
            t(
              'Select {{client}} in CC Switch. Choose Add Provider, select a custom provider, and enter {{systemName}} as its name.',
              { client: 'Codex', systemName: siteName }
            ),
            t(
              'Paste the API URL below and your {{systemName}} API key into the provider form. Keep the key private; never paste it into a public screenshot or repository.',
              { systemName: siteName }
            ),
            t(
              'Set the model to the exact ID copied from Model Square. Use the OpenAI Responses protocol for Codex.'
            ),
          ],
          extra: 'provider',
        },
        {
          id: 'verify',
          title: t('Enable and verify'),
          paragraphs: [
            t(
              'If the request fails, check the API key, protocol, model ID, and account quota, then follow the troubleshooting steps in the FAQ.'
            ),
          ],
          steps: [
            t('Save the provider and click Enable on its card in CC Switch.'),
            t(
              'Open a new terminal or restart the client, then start a new conversation. An existing session may still use the previous configuration.'
            ),
            t(
              'Send a short test message. Open Usage Logs in {{systemName}} to confirm the model, result, and usage for the request.',
              { systemName: siteName }
            ),
          ],
          extra: 'troubleshoot',
        },
      ],
    },
    {
      id: 'claude-code',
      title: t('Claude Code setup'),
      group: t('Setup guides'),
      intro: t(
        'Use CC Switch to save {{systemName}} as a provider, switch configurations, and connect your coding assistant without editing configuration files by hand.',
        { systemName: siteName }
      ),
      note: undefined,
      sections: [
        {
          id: 'prepare',
          title: t('Prepare your client and API key'),
          paragraphs: [],
          steps: [
            t(
              'Install CC Switch from its official website, then install or update {{client}} using the client’s official instructions.',
              { client: 'Claude Code' }
            ),
            t(
              'Sign in to {{systemName}}, open API Keys, and create a key for this client. Check its group, available quota, expiration, and model restrictions.',
              { systemName: siteName }
            ),
            t(
              'Open Model Square and copy an exact model ID that your key can access. Use a model that supports the client’s API protocol.'
            ),
          ],
          extra: 'prepare',
        },
        {
          id: 'provider',
          title: t('Add {{systemName}} in CC Switch', { systemName: siteName }),
          paragraphs: [
            t(
              'Use the server address above for Claude Code. Do not append /v1 or /v1/messages to this field.'
            ),
          ],
          steps: [
            t(
              'Select {{client}} in CC Switch. Choose Add Provider, select a custom provider, and enter {{systemName}} as its name.',
              { client: 'Claude Code', systemName: siteName }
            ),
            t(
              'Paste the API URL below and your {{systemName}} API key into the provider form. Keep the key private; never paste it into a public screenshot or repository.',
              { systemName: siteName }
            ),
            t(
              'Set the Claude model fields to model IDs available to your key. Use the Anthropic Messages protocol; the client adds /v1/messages to the server address.'
            ),
          ],
          extra: 'provider',
        },
        {
          id: 'verify',
          title: t('Enable and verify'),
          paragraphs: [
            t(
              'If the request fails, check the API key, protocol, model ID, and account quota, then follow the troubleshooting steps in the FAQ.'
            ),
          ],
          steps: [
            t('Save the provider and click Enable on its card in CC Switch.'),
            t(
              'Open a new terminal or restart the client, then start a new conversation. An existing session may still use the previous configuration.'
            ),
            t(
              'Send a short test message. Open Usage Logs in {{systemName}} to confirm the model, result, and usage for the request.',
              { systemName: siteName }
            ),
          ],
          extra: 'troubleshoot',
        },
      ],
    },
    {
      id: 'agents',
      title: t('Agent setup'),
      group: t('Setup guides'),
      intro: t(
        'This guide applies to Agents and chat applications with their own provider settings. Field names vary, but the required information is the same: protocol, server address, API key, and model ID.'
      ),
      sections: [
        {
          id: 'protocol',
          title: t('Choose the matching API protocol'),
          paragraphs: [
            t(
              'Open the Agent’s model or provider settings and add a custom provider. Choose OpenAI-compatible for Chat Completions or Responses, or Anthropic-compatible for Messages, according to the model and client support.'
            ),
            t(
              'If the Agent asks for a full endpoint instead of a base URL, use /v1/chat/completions, /v1/responses, or /v1/messages after the server address. Do not duplicate /v1.'
            ),
          ],
          steps: [],
          extra: 'protocol',
        },
        {
          id: 'settings',
          title: t('Fill in the provider settings'),
          paragraphs: [],
          steps: [
            t(
              'Name the provider {{systemName}} and paste the URL for the selected protocol.',
              { systemName: siteName }
            ),
            t(
              'Paste a model API key from API Keys into the API key field. Do not use your login password or a management access token.'
            ),
            t(
              'Enter the exact model ID from Model Square. If the Agent can fetch a model list, refresh it and select a model available to your key.'
            ),
            t(
              'Save the provider, select it as the active model, and start a new conversation. Use the connection test if your Agent provides one.'
            ),
          ],
          extra: undefined,
        },
        {
          id: 'verify',
          title: t('Verify the connection'),
          paragraphs: [
            t(
              'Send a short message and check Usage Logs. If basic chat works but tools, images, or other features fail, confirm that both the selected model and the Agent support that capability.'
            ),
          ],
          steps: [],
          extra: 'troubleshoot',
        },
      ],
    },
    {
      id: 'faq',
      title: t('Frequently asked questions'),
      group: t('FAQ'),
      intro: t(
        'Answers about choosing models, connecting applications, account access, and everyday API use.'
      ),
      sections: [
        {
          id: 'keys',
          title: t('Which key should I use?'),
          paragraphs: [
            t(
              'Use a model API key from API Keys in CC Switch or an Agent. Use an access token from Security & Access only for management endpoints under /api. They serve different purposes.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'models',
          title: t('How do I choose a model?'),
          paragraphs: [
            t(
              'Compare model capabilities, supported protocols, and your group’s prices in Model Square. Copy the exact model ID and choose a model that supports the features your application needs.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'subscriptions',
          title: t('Do I need a ChatGPT or Claude subscription?'),
          paragraphs: [
            t(
              '{{systemName}} API access is separate from ChatGPT and Claude consumer subscriptions. Check your {{systemName}} quota; a subscription to another service does not add quota here.',
              { systemName: siteName }
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'applications',
          title: t('Can I connect several applications or devices?'),
          paragraphs: [
            t(
              'Create a separate key for each application or device. This makes usage easier to track and lets you revoke one key without interrupting your other clients.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'capabilities',
          title: t('Can I use streaming, tools, and image inputs?'),
          paragraphs: [
            t(
              'These features require support from both the selected model and your application. Check the model details and choose the matching API protocol before enabling them.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'switch',
          title: t('Why did switching providers in CC Switch have no effect?'),
          paragraphs: [
            t(
              'Confirm that you clicked Enable for the correct client. Open a new terminal or restart the application and create a new session. Also check whether a local proxy or environment variable overrides the provider.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'limits',
          title: t('What should I do when requests are rate limited?'),
          paragraphs: [
            t(
              'Reduce concurrent requests and retry with exponential backoff. Limits can depend on the account, key, group, model, and upstream provider; check the actual error message.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
        {
          id: 'usage',
          title: t('Where can I check usage and charges?'),
          paragraphs: [
            t(
              'Review Usage Logs for individual requests and Wallet for your balance. Use Model Square for the current price and group information. The actual request record is the basis for troubleshooting usage.'
            ),
          ],
          steps: [],
          extra: undefined,
        },
      ],
    },
    {
      id: 'errors',
      title: t('Error explanations'),
      group: t('FAQ'),
      intro: t(
        'Status codes may come from {{systemName}} or an upstream provider. Check the response message and Usage Logs; the same code can have different causes.',
        { systemName: siteName }
      ),
      sections: [
        {
          id: 'error-400',
          statusCode: '400',
          title: t('Invalid request'),
          paragraphs: [
            t(
              'Verify JSON, required fields, model ID, and protocol-compatible parameters.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-401',
          statusCode: '401',
          title: t('Authentication failed'),
          paragraphs: [
            t(
              'Check that the API key is present, complete, enabled, and not expired.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-402',
          statusCode: '402',
          title: t('Insufficient credits (provider-specific)'),
          paragraphs: [
            t('Check account balance and provider billing or spending limits.'),
          ],
          steps: [],
        },
        {
          id: 'error-403',
          statusCode: '403',
          title: t('Permission denied'),
          paragraphs: [
            t(
              'Check key permissions, model restrictions, group access, and provider policies.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-404',
          statusCode: '404',
          title: t('Resource not found'),
          paragraphs: [
            t('Verify the base URL, endpoint path, model ID, and resource ID.'),
          ],
          steps: [],
        },
        {
          id: 'error-408',
          statusCode: '408',
          title: t('Request timeout'),
          paragraphs: [
            t(
              'Check client and gateway timeouts, shorten the request, or use streaming when supported.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-413',
          statusCode: '413',
          title: t('Request too large'),
          paragraphs: [
            t(
              'Reduce the request body, attachments, or image sizes to fit the endpoint limits.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-429',
          statusCode: '429',
          title: t('Rate or quota limit exceeded'),
          paragraphs: [
            t(
              'Reduce concurrency and follow Retry-After when present. Check quota limits if the message indicates them.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-500',
          statusCode: '500',
          title: t('Internal server error'),
          paragraphs: [
            t(
              'Retry temporary failures with backoff. If they persist, contact support with the request ID.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-502',
          statusCode: '502',
          title: t('Invalid upstream response'),
          paragraphs: [
            t(
              'Retry temporary failures with backoff. If they persist, contact support with the request ID.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-503',
          statusCode: '503',
          title: t('Service unavailable'),
          paragraphs: [
            t(
              'Retry temporary failures with backoff. If they persist, contact support with the request ID.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-504',
          statusCode: '504',
          title: t('Gateway timeout'),
          paragraphs: [
            t(
              'Check client and gateway timeouts, shorten the request, or use streaming when supported.'
            ),
          ],
          steps: [],
        },
        {
          id: 'error-529',
          statusCode: '529',
          title: t('Upstream overloaded (provider-specific)'),
          paragraphs: [
            t(
              'Retry temporary failures with backoff. If they persist, contact support with the request ID.'
            ),
          ],
          steps: [],
        },
      ],
    },
  ]
}
