/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The admin setup wizard's SDK, published to the page as `@hryvinskyi/admin-setup-wizard`.
 *
 * It is the one surface the wizard's shell and every step plug-in import: the domain model and its rules, the
 * application's use cases, the wire parsers, the runtime and its registries, the contexts and the hooks that read the
 * page's state, the wording, the kit's parts bound to a setting, and the frame's own parts (drawn in the frame's
 * `admin-setup-wizard-*` classes, which the frame's stylesheet draws under the page's root). The page loads it once and
 * every bundle imports it through the bare specifier, so the context a plug-in's hook reads is the one the shell
 * provides. A file that imported any of this by relative path would carry its own copy, and its hooks would find no
 * provider.
 *
 * It is built on the admin UI kit (`@hryvinskyi/admin-ui`), which the page loads beside it, and passes on the kit's
 * readers, request failures, JSON client and components under the names it has always published them by. The kit's
 * own components word themselves in the kit's phrases and read the kit's context, which the island start provides
 * around the frame.
 *
 * A step plug-in is an ES module whose default export is `register(sdk: WizardSdk): void`; through `sdk` it adds
 * steps, required-value rules and draft items, fills the places of the frame's own parts it may fill (the closing
 * step's sections, the primary button's label, the saved panel, the header's badges), reads the data the server sent
 * for it, and words what it reports.
 *
 * Errors are recognised by name and shape (`isRequestError`, `isContractError`, `isMissingEndpointError`,
 * `error.name`), never by `instanceof`: a class reached from another bundle is not the class this file defines.
 */

/* Domain: the model and its rules. */
export type { Brand } from '@hryvinskyi/admin-ui';
export * from '../domain/diff.ts';
export * from '../domain/draft.ts';
export * from '../domain/draft-item.ts';
export * from '../domain/inheritance.ts';
export type { JsonObject, JsonValue } from '@hryvinskyi/admin-ui';
export * from '../domain/origin.ts';
export * from '../domain/result.ts';
export * from '../domain/review.ts';
export * from '../domain/scope.ts';
export * from '../domain/setting.ts';
export type { SettingState, WizardSnapshot } from '../domain/snapshot.ts';
export * from '../domain/steps.ts';
export * from '../domain/validation.ts';
export * from '../domain/view.ts';

/* Application: draft items, ports, request failures, saving, the wizard store. */
export {
    defineDraftItem,
    type DraftItemDefinition,
    type DraftItemSaving,
    type ItemRebase,
    type ItemRowRefusal,
    type ItemSettlement,
    type RegisteredDraftItem,
    type SavableItem,
    type SaveOrder,
} from '../application/draft-item-definition.ts';
export { draftValues, type WireDraftValue } from '../application/draft-values.ts';
export type {
    ItemEndpoints,
    ItemRequestOptions,
    ItemTransport,
    ItemTransports,
    Logger,
    Navigator,
    SessionRenewal,
    SettingsGateway,
} from '../application/ports.ts';
export {
    failureOf,
    isRequestError,
    RequestError,
    type RequestErrorKind,
    type RequestFailure,
} from '@hryvinskyi/admin-ui';
export type { SaveFailureReason, SaveResponse, SaveResult } from '../application/responses.ts';
export {
    allSaved,
    type RowOutcome,
    type SaveOutcome,
    type SaveReport,
    type SessionRenewalOutcome,
} from '../application/save-all.ts';
export {
    itemBlockers,
    saveBlockers,
    type ItemBlocker,
    type SaveBlocker,
    type StepCheck,
} from '../application/save-readiness.ts';
export type { Session, SessionEndpoints, SessionLinks, SessionSource } from '../application/session.ts';
export {
    isSaving,
    itemEdit,
    type FieldKey,
    type ItemEdit,
    type SaveStatus,
    type WizardAction,
    type WizardActions,
    type WizardState,
} from '../application/wizard-store.ts';

/* Adapters: the readers every parser is built from, the wire parsers, the JSON client, leaving the page. */
export {
    at,
    bool,
    branded,
    ContractError,
    filledText,
    finite,
    isContractError,
    isRecord,
    items,
    json,
    jsonObject,
    keyed,
    list,
    optional,
    record,
    text,
    type Fields,
} from '@hryvinskyi/admin-ui';
export { parseSession, parseState, type WireSession, type WireState } from '../adapters/contract.ts';
export {
    parsePageConfig,
    type PageConfig,
    type PluginReference,
    type WirePageConfig,
    type WizardIdentity,
} from '../adapters/page-config.ts';
export {
    createJsonClient,
    DEFAULT_DEADLINE_MS,
    type Fetch,
    type HttpResponse,
    type JsonClient,
    type JsonClientOptions,
    type JsonRequestOptions,
} from '@hryvinskyi/admin-ui';
export {
    isMissingEndpointError,
    MissingEndpointError,
    READ_DEADLINE_MS,
    SAVE_DEADLINE_MS,
} from '../adapters/http-gateway.ts';
export { createBrowserNavigator, type BrowserWindow } from '../adapters/browser-navigator.ts';

/* Composition: the runtime, plug-in registration, steps, items, the provider. */
export {
    applyPlugin,
    createWizardRuntime,
    type PluginRegister,
    type RuntimeDependencies,
    type WizardRuntime,
    type WizardSdk,
} from './runtime.ts';
export {
    StepTakenError,
    type ClosingStep,
    type StepContribution,
    type StepRegistry,
    type StepSummaryContext,
} from './steps.ts';
export { DraftItemTakenError, MissingItemSliceError, type DraftItemRegistry } from './items.ts';
export {
    SlotTakenError,
    type HeaderBadge,
    type HeaderBadgeView,
    type ReviewSection,
    type SaveLabel,
    type SavedFact,
    type SavedLink,
    type SavedLinks,
    type SavedPanelContext,
    type SavedPanelContribution,
    type SlotContributions,
    type SlotRegistry,
} from './slots.ts';
export type { FaultLog } from './faults.ts';
export type { StepCalls } from './step-calls.ts';
export { WizardProvider, type WizardProviderProps } from './context.tsx';

/* Wording. */
export { createTranslator, type PhraseParam, type Translator, type TranslatorOptions } from './i18n/translator.ts';

/* Hooks. */
export { useEditLock, useWizard, type WizardBinding } from './hooks/use-wizard.ts';
export {
    useExtensionData,
    useFaultLog,
    useJsonClient,
    useLogger,
    useSteps,
    useT,
    useWizardIdentity,
    type StepsBinding,
} from './hooks/use-runtime.ts';
export { useChangeCount, type Subscribe } from './hooks/use-change-count.ts';
export { useSession, type SessionBinding } from './hooks/use-session.ts';
export { useScope, useSetting, type ScopeBinding, type SettingBinding } from './hooks/use-setting.ts';
export { useDraftItem, type DraftItemBinding, type ItemEditAnswer } from './hooks/use-draft-item.ts';
export { useItemEndpoints } from './hooks/use-item-endpoints.ts';
export { LEAVE_PHRASE, useLeaveGuard, type LeaveGuard } from './hooks/use-leave-guard.ts';
export { useSave, type SaveBinding } from './hooks/use-save.ts';
export { useSaveBlockers, type StepBlocker } from './hooks/use-save-blockers.ts';
export { useLatestRequest, type LatestRequest, type Remote } from './hooks/use-latest-request.ts';
export { useStepNavigation, type StepNavigation, type StepView } from './hooks/use-step-navigation.ts';
export { usePageLinks, type PageLinks } from './hooks/use-page-links.ts';
export {
    useHeaderBadges,
    useReviewSections,
    useSaveLabel,
    useSavedPanel,
    type SavedPanelView,
    type ShownHeaderBadge,
} from './hooks/use-slots.ts';

/*
 * The admin UI kit's parts a step composes, as the kit publishes them: the page loads the kit once, and these are its
 * components. A step may import them, and the kit's other parts, from `@hryvinskyi/admin-ui` directly.
 */
export {
    FALLBACK_ICON,
    Icon,
    ICON_NAMES,
    iconOr,
    isIconName,
    type IconName,
    type IconProps,
    type IconSize,
} from '@hryvinskyi/admin-ui';
export {
    Button,
    DisclosureButton,
    ExternalLink,
    type ButtonProps,
    type ButtonVariant,
    type DisclosureButtonProps,
    type ExternalLinkProps,
} from '@hryvinskyi/admin-ui';
export { Card, Columns, Panel, type CardProps, type ColumnsProps, type PanelProps } from '@hryvinskyi/admin-ui';
export {
    MessageStrip,
    Notice,
    type MessageAction,
    type MessageRole,
    type MessageStripProps,
    type NoticeProps,
    type Tone,
} from '@hryvinskyi/admin-ui';
export { Badge, type BadgeProps, type BadgeVariant } from '@hryvinskyi/admin-ui';
export { RadioCards, type RadioCardsProps, type RadioOption } from '@hryvinskyi/admin-ui';
export { Switch, type SwitchProps } from '@hryvinskyi/admin-ui';
export { SelectInput, type SelectInputProps, type SelectOption } from '@hryvinskyi/admin-ui';
export { TextInput, type ControlWidth, type TextInputProps } from '@hryvinskyi/admin-ui';
export { describedBy, fieldIds, type FieldIds } from '@hryvinskyi/admin-ui';
export {
    StatusPanel,
    type PanelState,
    type StatusLine,
    type StatusPanelProps,
} from '@hryvinskyi/admin-ui';
export { choiceAfterKey } from '@hryvinskyi/admin-ui';

/*
 * The kit's parts bound to the wizard: a setting's field, where its value comes from, and its secret, each reading the
 * wizard's state and wording it in the frame's words.
 */
export {
    FieldRow,
    SettingField,
    settingControlId,
    type FieldControl,
    type FieldRowProps,
    type SettingFieldProps,
} from './fields/FieldRow.tsx';
export { OriginLine, OriginNotice, type OriginLineProps, type OriginNoticeProps } from './fields/OriginLine.tsx';
export { SecretInput, type SecretInputProps } from './fields/SecretInput.tsx';

/* The frame's own parts the shell composes. */
export { FrameHeader, type FrameHeaderProps } from './frame/FrameHeader.tsx';
export { ScopeBar, type ScopeBarProps } from './frame/ScopeBar.tsx';
export { Stepper, type StepperProps } from './frame/Stepper.tsx';
export { StepHeading, type StepHeadingProps } from './frame/StepHeading.tsx';
export { Footer, type FooterProps } from './frame/Footer.tsx';
