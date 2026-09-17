// Stores calculated statistics (min, max, mean payroll values)
var dataStats = {};

// Array of attributes for payrolls of each team from 2019-2025
var attributes = [
    "payroll_2019",
    "payroll_2020",
    "payroll_2021",
    "payroll_2022",
    "payroll_2023",
    "payroll_2024",
    "payroll_2025"
];

// Tracks the index for the sequence slider
var currentIndex = 0;

// Creates the leaflet map and sets the minimum zoom level
var map = L.map('map', {
    minZoom: 3
});

// Sets geographic bounds to keep users from panning outside of the US
var usBounds = L.latLngBounds(
    [20, -130],
    [55, -60]
);

// Restricts the user to the defined bounds
map.setMaxBounds(usBounds);
map.options.maxBoundsViscosity = 1.0;

// Stores the geoJSON layer containing proportional symbols for each team
var teamLayer;

// Adds basemap from Carto
L.tileLayer('https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png?key=cb1_3p40_1_61abe2d519b2a90fd0510078', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19
}).addTo(map);

// Calculates the summary statistics across the dataset to size the proportional symbols in the legend
function calcStats(data) {
    var allValues = [];
    for (var feature of data.features) {
        for (var i = 0; i < attributes.length; i++) {
            var value = Number(feature.properties[attributes[i]]);
            allValues.push(value);
        }
    }
    dataStats.min = Math.min(...allValues);
    dataStats.max = Math.max(...allValues);
    var sum = allValues.reduce(function(a, b) {
        return a + b;
    }, 0);
    dataStats.mean = sum / allValues.length;
}

// Calculates proportional symbol radius using Flannery perceptual scaling
function calcPropRadius(attValue) {
    var minRadius = 5;
    var radius = 1.0083 * Math.pow(attValue / dataStats.min, 0.5715) * minRadius;
    return radius;
}

// Creates popup content for each team, displaying location & team name and payroll for the selected year
function createPopupContent(properties, attribute) {
    var popupContent = "<p><b>Team:</b> " + properties.team + "</p>";
    var year = attribute.split("_")[1];
    popupContent += "<p><b>Payroll (" + year + "):</b> $" +
        Number(properties[attribute]).toLocaleString() + "M</p>";
    return popupContent;
}

// Converts GeoJSON points into Leaflet circle markers. The radius of each circle represents team payroll
function pointToLayer(feature, latlng) {
    var attribute = attributes[currentIndex];
    var options = {
        fillColor: "#ff0000",
        color: "#000",
        weight: 1,
        opacity: 1,
        fillOpacity: 0.8
    };
    var attValue = Number(feature.properties[attribute]);
    options.radius = calcPropRadius(attValue);
    var layer = L.circleMarker(latlng, options);
    var popupContent = createPopupContent(feature.properties, attribute);
    layer.bindPopup(popupContent, {
        offset: new L.Point(0, -options.radius)
    });
    return layer;
}

// Creates the sequence control slider & forward/reverse buttons and adds to map
function createSequenceControls() {
    var SequenceControl = L.Control.extend({
        options: {
            position: 'bottomleft'
        },
        onAdd: function() {
            var container = L.DomUtil.create('div', 'sequence-control-container');
            container.insertAdjacentHTML(
                'beforeend',
                '<button class="step" id="reverse" title="Reverse">&#9664;</button>'
            );
            container.insertAdjacentHTML(
                'beforeend',
                '<input class="range-slider" type="range">'
            );
            container.insertAdjacentHTML(
                'beforeend',
                '<button class="step" id="forward" title="Forward">&#9654;</button>'
            );
            L.DomEvent.disableClickPropagation(container);
            return container;
        }
    });
    map.addControl(new SequenceControl());
    document.querySelector(".range-slider").max = attributes.length -1;
    document.querySelector(".range-slider").min = 0;
    document.querySelector(".range-slider").value = 0;
    document.querySelector(".range-slider").step = 1;
}

// Creates proportional symbols from geojson data and adds to map
function createPropSymbols(data) {
    teamLayer = L.geoJSON(data, {
        pointToLayer: function(feature, latlng){
            return pointToLayer(feature, latlng);
        }
    }).addTo(map);
    map.fitBounds(teamLayer.getBounds(), {
        padding:[20,20]
    });
}

// Updates the symbol sizes and popup content depending on year selected
function updatePropSymbols() {
    var attribute = attributes[currentIndex];
    var year = attribute.split("_")[1];
    document.querySelector("span.year").innerHTML = year;
    teamLayer.eachLayer(function(layer) {
        var attValue = Number(layer.feature.properties[attribute]);
        var radius = calcPropRadius(attValue);
        layer.setRadius(radius);
        var popupContent = createPopupContent(
            layer.feature.properties,
            attribute
        );
        layer.setPopupContent(popupContent);
    });
}

// Adds event listeners to slider and forward/reverse buttons to allow user to change seasons
function addEventListeners() {
    document.querySelector(".range-slider")
        .addEventListener("input", function() {
            currentIndex = Number(this.value);
            updatePropSymbols();
        });
    document.querySelector("#forward")
        .addEventListener("click", function() {
            currentIndex++;
            if (currentIndex > attributes.length - 1) {
                currentIndex = 0;
            }
            document.querySelector(".range-slider").value = currentIndex;
            updatePropSymbols();
        });
    document.querySelector("#reverse")
        .addEventListener("click", function() {
            currentIndex--;
            if (currentIndex < 0) {
                currentIndex = attributes.length - 1;
            }
            document.querySelector(".range-slider").value = currentIndex;
            updatePropSymbols();
        });
}

// Creates the map legend showing the current year and reference circles
function createLegend() {
    var LegendControl = L.Control.extend({
        options: {
            position: 'bottomright'
        },
        onAdd: function(){
            var container = L.DomUtil.create('div', 'legend-control-container');
            container.innerHTML = '<p class="temporalLegend"><b>Payroll in <span class="year">2019</span></b></p>';
            var svg = '<svg id="attribute-legend" width="160px" height="60px">';
            var circles = ["max", "mean", "min"];
            for (var i = 0; i < circles.length; i++) {
                var radius = calcPropRadius(dataStats[circles[i]]);
                var cy = 59 - radius;
                svg += '<circle class="legend-circle" id="' + circles[i] +
                    '" r="' + radius +
                    '" cy="' + cy +
                    '" fill="#ff0000" fill-opacity="0.8" stroke="#000000" cx="30"/>';
                var textY = i * 20 + 20;
                svg += '<text id="' + circles[i] + '-text" x="65" y="' + textY + '">' +
                    '$' + Math.round(dataStats[circles[i]]).toLocaleString() + 'M</text>';
            }
            svg += "</svg>";
            container.insertAdjacentHTML('beforeend', svg);
            return container;
        }
    });
    map.addControl(new LegendControl());
}

// creates a button allowing the user to reset the map view to the intial view of all teams
function createResetButton() {
    var ResetControl = L.Control.extend({
        options: {
            position: 'topleft'
        },
        onAdd: function () {
            var container = L.DomUtil.create('div', 'reset-control-container');
            container.innerHTML = '<button id="reset-view">Reset View</button>';
            L.DomEvent.disableClickPropagation(container);
            return container;
        }
    });
    map.addControl(new ResetControl());
    document.getElementById("reset-view").addEventListener("click", function() {
        map.fitBounds(teamLayer.getBounds(), {
            padding: [20, 20]
        });
    });
}

// creates a button that displays the about page
function createAboutButton() {
    var AboutControl = L.Control.extend({
        options: {
            position: 'topleft'
        },
        onAdd: function() {
            var container = L.DomUtil.create('div', 'about-control-container');
            container.innerHTML = '<button id="about-button">About</button>';
            L.DomEvent.disableClickPropagation(container);
            return container;
        }
    });
    map.addControl(new AboutControl());
    document.getElementById("about-button").addEventListener("click", function() {
        document.getElementById("intro-overlay").style.display = "flex";
    });
}

// Loads the geojson and initializes the map elements
fetch("data/mlb_payroll.geojson")
    .then(function(response) {
        return response.json();
    })
    .then(function(json) {
        calcStats(json);
        createPropSymbols(json);
        createSequenceControls();
        createLegend();
        createResetButton();
        createAboutButton();
        addEventListeners();
    });

// Hides the "about" overlay when user clicks "Explore Map" button
    window.onload = function () {
    document.getElementById("enter-map").addEventListener("click", function() {
        document.getElementById("intro-overlay").style.display = "none";
    });
};