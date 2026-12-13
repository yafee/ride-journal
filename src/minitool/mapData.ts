import { ADMIN_PLACES } from '../core/adminPlacesData';
import { LAKE_SHORELINES } from '../core/lakeShorelinesData';
import { LANDMARKS } from '../core/landmarksData';
import { COUNTIES, FEATURES } from '../core/placesData';

window.rideLabelPlaceCatalog = {
  counties: COUNTIES,
  features: [...FEATURES, ...LANDMARKS],
  shorelines: LAKE_SHORELINES,
  administrative: ADMIN_PLACES,
};
