#if __has_include("../hardware/DrainNode/Measurements.h")
#include "../hardware/DrainNode/Measurements.h"
#else
#include "../DrainNode/Measurements.h"
#endif
#include <cassert>
int main(){
 Volume volume;
 assert(std::isnan(volume.update(2,1000,0)));
 assert(std::isnan(volume.update(2,0,10)));
 assert(volume.update(45,6000,450)==1.0);
 assert(volume.update(45,3000,450)==2.0);
 assert(volume.litres==0.2);
 assert(std::isnan(airGap(0)));
 assert(std::abs(airGap(1000)-17.15)<.001);
 assert(std::isnan(depthCm(0,20)));
 assert(std::isnan(depthCm(50,51)));
 assert(depthCm(50,35)==15);
}
