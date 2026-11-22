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
 * Reads a wizard's save request: a JSON body `{"changes": [...]}`
 *
 * Only the list itself is checked here; each change is checked by the saver, which refuses the whole request when one
 * is malformed.
 *
 * @api
 */
interface SaveRequestReaderInterface
{
    /**
     * Read the changes to save
     *
     * @param RequestInterface $request
     * @return list<mixed> The changes, in the order the browser sent them
     * @throws InvalidWizardRequestException When the body is not a JSON object (reason `body`) or holds no list of
     *     changes (reason `changes`)
     */
    public function read(RequestInterface $request): array;
}
