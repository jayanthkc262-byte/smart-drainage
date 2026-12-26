-- Open var/drainage-datasets.sqlite after running python tools/dataset_db.py
SELECT station_id, elapsed_s, event_name, depth_cm
FROM events WHERE station_id='DN-04' ORDER BY elapsed_s;

SELECT district, COUNT(*) AS sites, MAX(peak_cm) AS peak_cm, SUM(missing_s) AS link_loss_s
FROM stations JOIN peaks USING(station_id) GROUP BY district ORDER BY district;

SELECT label, forest_prediction, COUNT(*) AS windows
FROM ml_predictions GROUP BY label, forest_prediction;

SELECT event_type, COUNT(*) AS count
FROM events GROUP BY event_type ORDER BY event_type;
