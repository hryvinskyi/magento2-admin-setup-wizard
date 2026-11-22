<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

/**
 * Something a step plug-in edits in a wizard that is not a setting — rows of its own, such as a list of entries or a
 * switch per category — and saves through an endpoint of its own module
 *
 * The wizard knows nothing about an item but its place: it hands the item's slice of state to the page, only to a
 * user the item's access rule allows, and gives the page the item's endpoints as full admin addresses built for the
 * current session (they carry the session's secret key, so the browser cannot build them). Settings are saved by the
 * wizard; the item is saved by its own endpoint.
 *
 * A module registers a provider as an item of the `draftItems` argument of this module's
 * `Hryvinskyi\AdminSetupWizard\Model\Item\DraftItems` in its own global `etc/di.xml`, grouped under the wizard id,
 * then named after the item id.
 *
 * What an item's save endpoint must do:
 * - check its own access rule, the one getAclResource() names, before it reads anything, as every admin action does;
 * - take a POST with a JSON body, read through `Api\Http\JsonBodyInterface`; the admin's form key travels in the query
 *   string, where the platform checks it before the action runs;
 * - be safe to repeat: a person presses save again after a timeout, so the same request sent twice leaves the same
 *   rows as sent once (key the rows by what they are, never append);
 * - answer through `Api\Http\JsonAnswerInterface`: a request it refuses throws an InvalidWizardRequestException
 *   (400 `{"error": reason}`), anything else is logged and answers 500 `{"error": "error"}`; what the work returns is
 *   the answer, and the item's new slice in it lets the page rebase onto what was saved.
 *
 * @api
 */
interface DraftItemProviderInterface
{
    /**
     * What an item id and an endpoint name are made of: a lower-case letter, then up to 31 lower-case letters, digits
     * and underscores
     */
    public const ID_PATTERN = '/^[a-z][a-z0-9_]{0,31}$/D';

    /**
     * Get the id of the item, the name it is registered under
     *
     * @return string Matches ID_PATTERN
     */
    public function getId(): string;

    /**
     * Get the access rule a user needs to see and save the item
     *
     * @return string An ACL resource id, as `Vendor_Module::resource`
     */
    public function getAclResource(): string;

    /**
     * Get the item's endpoints
     *
     * A provider that throws here, or gives a name or a route that cannot be used, is logged and its item is left out
     * of the wizard's addresses; the wizard still opens.
     *
     * @return array<string, string> Admin route paths of the provider's own module, one to three segments, as
     *     `frontname/controller/action`, keyed by a name that matches ID_PATTERN, such as `save`
     * @throws \Exception When the endpoints cannot be read
     */
    public function getEndpoints(): array;

    /**
     * Get the item's slice of the wizard's state, as the page starts from it
     *
     * Plain JSON data — never a secret, since the whole slice is sent to the browser. A provider that cannot read its
     * slice throws: the wizard logs it and opens without the item.
     *
     * @return array<string, mixed> The slice's fields, keyed by name
     * @throws \Exception When the slice cannot be read
     */
    public function state(): array;
}
