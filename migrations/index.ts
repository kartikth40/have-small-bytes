import * as migration_20261122_163347 from './20261122_163347';
import * as migration_20261127_164055 from './20261127_164055';
import * as migration_20261127_174657 from './20261127_174657';
import * as migration_20261127_201631_category_icon_and_palette from './20261127_201631_category_icon_and_palette';
import * as migration_20261128_131531_demo_posts from './20261128_131531_demo_posts';
import * as migration_20261128_142208_feature_switches from './20261128_142208_feature_switches';
import * as migration_20261128_151637_comment_soft_delete from './20261128_151637_comment_soft_delete';
import * as migration_20261128_152529_reader_is_author from './20261128_152529_reader_is_author';
import * as migration_20261128_155045_views_dedupe from './20261128_155045_views_dedupe';
import * as migration_20261128_161514_reader_profile from './20261128_161514_reader_profile';
import * as migration_20261128_164217_usernames_profile_views from './20261128_164217_usernames_profile_views';
import * as migration_20261129_083733_support_link from './20261129_083733_support_link';
import * as migration_20261129_084224_support_places from './20261129_084224_support_places';

export const migrations = [
  {
    up: migration_20261122_163347.up,
    down: migration_20261122_163347.down,
    name: '20261122_163347',
  },
  {
    up: migration_20261127_164055.up,
    down: migration_20261127_164055.down,
    name: '20261127_164055',
  },
  {
    up: migration_20261127_174657.up,
    down: migration_20261127_174657.down,
    name: '20261127_174657',
  },
  {
    up: migration_20261127_201631_category_icon_and_palette.up,
    down: migration_20261127_201631_category_icon_and_palette.down,
    name: '20261127_201631_category_icon_and_palette',
  },
  {
    up: migration_20261128_131531_demo_posts.up,
    down: migration_20261128_131531_demo_posts.down,
    name: '20261128_131531_demo_posts',
  },
  {
    up: migration_20261128_142208_feature_switches.up,
    down: migration_20261128_142208_feature_switches.down,
    name: '20261128_142208_feature_switches',
  },
  {
    up: migration_20261128_151637_comment_soft_delete.up,
    down: migration_20261128_151637_comment_soft_delete.down,
    name: '20261128_151637_comment_soft_delete',
  },
  {
    up: migration_20261128_152529_reader_is_author.up,
    down: migration_20261128_152529_reader_is_author.down,
    name: '20261128_152529_reader_is_author',
  },
  {
    up: migration_20261128_155045_views_dedupe.up,
    down: migration_20261128_155045_views_dedupe.down,
    name: '20261128_155045_views_dedupe',
  },
  {
    up: migration_20261128_161514_reader_profile.up,
    down: migration_20261128_161514_reader_profile.down,
    name: '20261128_161514_reader_profile',
  },
  {
    up: migration_20261128_164217_usernames_profile_views.up,
    down: migration_20261128_164217_usernames_profile_views.down,
    name: '20261128_164217_usernames_profile_views',
  },
  {
    up: migration_20261129_083733_support_link.up,
    down: migration_20261129_083733_support_link.down,
    name: '20261129_083733_support_link',
  },
  {
    up: migration_20261129_084224_support_places.up,
    down: migration_20261129_084224_support_places.down,
    name: '20261129_084224_support_places'
  },
];
