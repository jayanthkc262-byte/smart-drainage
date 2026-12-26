#pragma once
#include <cmath>
#include <stdint.h>

struct Volume {
    double litres=0;
    double update(uint32_t count,uint32_t ms,double pulsesPerLitre) {
        if (ms==0 || pulsesPerLitre<=0) return NAN;
        const double delta=count/pulsesPerLitre;
        litres+=delta;
        return 60000.0*delta/ms;
    }
};
inline double airGap(uint32_t durationUs) {
    double gap=durationUs*0.0343/2;
    return (durationUs==0 || gap>600) ? NAN : gap;
}
inline double depthCm(double mount,double gap) {
    return (mount>0 && gap>0 && gap<=mount)? mount-gap : NAN;
}
