/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/** An entry that imports the UI library without leaving it to the import map. */
import { h } from 'preact';

export const node = () => h('p', null, 'hello');
