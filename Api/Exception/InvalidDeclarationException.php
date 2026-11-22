<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * A wizard, a setting, a kind, a field handler, a draft item or a contribution to a wizard's page declared in
 * `di.xml` cannot be used
 *
 * Thrown when the wizard the declaration belongs to is asked for, never earlier, so a wrong declaration of one wizard
 * leaves every other wizard working. The reason is machine-readable (one of the REASON_* constants); the message
 * names the wizard and the entry, and is never translated: it is meant for the developer who wrote the declaration.
 *
 * @api
 */
class InvalidDeclarationException extends \LogicException
{
    /**
     * The declaration is not an array, names a key the declaration does not know, or gives a value of the wrong type
     */
    public const REASON_DECLARATION = 'declaration';
    public const REASON_WIZARD_ID = 'wizard_id';
    public const REASON_TITLE = 'title';
    public const REASON_BREADCRUMBS = 'breadcrumbs';
    public const REASON_ICON = 'icon';
    public const REASON_ACL_RESOURCE = 'acl_resource';
    public const REASON_MENU_ID = 'menu_id';
    public const REASON_CONFIG_SECTION = 'config_section';
    public const REASON_CLOSE_ROUTE = 'close_route';
    public const REASON_REACH = 'reach';
    public const REASON_SETTING_KEY = 'setting_key';
    public const REASON_PATH = 'path';

    /**
     * A setting names no kind, or a kind no module registered
     */
    public const REASON_KIND = 'kind';
    public const REASON_STEP = 'step';

    /**
     * A pattern is empty, or uses a construct the browser would read differently
     */
    public const REASON_PATTERN = 'pattern';
    public const REASON_BOUNDS = 'bounds';

    /**
     * Two settings of one wizard are stored under the same config path
     */
    public const REASON_DUPLICATE_PATH = 'duplicate_path';

    /**
     * The configuration page has no field with a label stored under a setting's path
     */
    public const REASON_FIELD = 'field';

    /**
     * An item of the setting kinds is not a kind, or is registered under another code than its own
     */
    public const REASON_KIND_REGISTRATION = 'kind_registration';

    /**
     * An item of the field handlers is not a field handler, or a wizard's handlers are not an array
     */
    public const REASON_FIELDS_REGISTRATION = 'fields_registration';

    /**
     * An item of the draft items is not a provider, is registered under another name than its id, or has an id or an
     * access rule that cannot be used, or a wizard's items are not an array
     */
    public const REASON_ITEM_REGISTRATION = 'item_registration';

    /**
     * A field handler gave a value for a config path the setting is not stored under
     */
    public const REASON_FIELD_VALUES = 'field_values';

    /**
     * A contribution to a wizard's page is not registered as one, or gives a phrase, a plug-in, an import, a
     * stylesheet or extension data that cannot be used
     */
    public const REASON_CONTRIBUTION = 'contribution';

    /**
     * Two contributions to one wizard's page give one phrase key, plug-in id, import specifier or plug-in's extension
     * data different values
     */
    public const REASON_CONTRIBUTION_CLASH = 'contribution_clash';

    /**
     * An import map entry is not a bare specifier mapped to a module's file id, or an entry module is not a module's
     * file id
     */
    public const REASON_IMPORT = 'import';

    /**
     * @param string $reason One of the REASON_* constants
     * @param string $message What is wrong and where it was declared, in plain English
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $reason,
        string $message,
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, 0, $previous);
    }

    /**
     * Get the machine-readable reason: one of the REASON_* constants
     *
     * @return string
     */
    public function getReason(): string
    {
        return $this->reason;
    }
}
