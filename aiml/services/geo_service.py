import numpy as np
from sklearn.cluster import DBSCAN
from utils.config_loader import load_config
from utils.logger import get_logger

logger = get_logger(__name__)

EARTH_RADIUS_M = 6_371_000

try:
    config = load_config()
except Exception as e:
    logger.error(f"Failed to load configuration: {e}")
    config = {}

class GeoHotspotService:
    def __init__(self):
        hotspot_config = config.get('hotspot', {})
        self.radius_m = float(hotspot_config.get('radius_m', 500))
        self.min_samples = hotspot_config.get('min_samples', 5)
        
    def _convert_to_radians(self, coordinates):
        """Converts lat/long to radians for haversine metric."""
        return np.radians(coordinates)
        
    def detect_hotspots(self, coordinates_list):
        """
        Takes a list of dicts [{'lat': float, 'long': float}] and returns cluster assignments.
        """
        if not coordinates_list:
            logger.warning("Empty coordinates list provided for hotspot detection.")
            return {"clusters": [], "total_clusters": 0, "noise_points": [], "total_noise": 0}
            
        try:
            # Extract coordinates into numpy array
            coords_array = np.array([[point['lat'], point['long']] for point in coordinates_list])
            
            # Use Haversine distance correctly with radians
            coords_rad = self._convert_to_radians(coords_array)
            
            # The haversine metric measures angles, so the radius must be converted
            # from metres to radians. Passing 0.005 here would mean about 32 km.
            clustering = DBSCAN(
                eps=self.radius_m / EARTH_RADIUS_M,
                min_samples=self.min_samples,
                metric='haversine',
                algorithm='ball_tree',
            ).fit(coords_rad)

            labels = clustering.labels_
            
            clusters = {}
            noise = []
            
            for i, label in enumerate(labels):
                point = coordinates_list[i]
                if label == -1:
                    noise.append(point)
                else:
                    cluster_id = str(label)
                    if cluster_id not in clusters:
                        clusters[cluster_id] = {
                            "center": {"lat": 0.0, "long": 0.0},
                            "points": [],
                            "count": 0
                        }
                    
                    clusters[cluster_id]["points"].append(point)
                    clusters[cluster_id]["count"] += 1
                    
            # Calculate centers for clusters
            for cluster_id, data in clusters.items():
                pts = np.array([[p['lat'], p['long']] for p in data['points']])
                center = np.mean(pts, axis=0)
                data['center'] = {"lat": round(float(center[0]), 6), "long": round(float(center[1]), 6)}
                
            logger.info(f"Hotspot detection complete. Found {len(clusters)} clusters and {len(noise)} noise points.")
            
            return {
                "clusters": list(clusters.values()),
                "total_clusters": len(clusters),
                "noise_points": noise,
                "total_noise": len(noise)
            }
            
        except Exception as e:
            logger.error(f"Error during hotspot detection: {e}")
            raise

geo_service = GeoHotspotService()
