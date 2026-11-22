<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Http;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;
use Magento\Framework\App\RequestInterface;

/**
 * Reads the JSON object a wizard request carries as its body
 *
 * The body is JSON, so the admin's form key never travels in it: the browser sends that in the query string.
 *
 * @api
 */
interface JsonBodyInterface
{
    /**
     * Decode the request body
     *
     * @param RequestInterface $request
     * @return array<mixed> The object's fields, keyed by name
     * @throws InvalidWizardRequestException When the body is not a JSON object (reason `body`)
     */
    public function read(RequestInterface $request): array;
}
