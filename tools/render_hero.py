"""Render the original Fieldwork hero using Blender's bundled Python."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
vertices, faces = [], []
rows, sides = 240, 64
for i in range(rows):
    t = i * math.tau / rows
    center = Vector((1.57 * math.sin(2*t), 0.91 * math.sin(t), .48 * math.cos(t)))
    tangent = Vector((3.14 * math.cos(2*t), .91 * math.cos(t), -.48 * math.sin(t))).normalized()
    first = tangent.cross(Vector((0,0,1))).normalized()
    second = tangent.cross(first)
    for j in range(sides):
        a = j * math.tau / sides
        angle = a + 2*t
        radius = (0.28 + 0.064*math.cos(3*a)) * (1 + .11*math.cos(2*t))
        vertices.append(center + radius*(math.cos(angle)*first + math.sin(angle)*second))
        faces.append((i*sides+j, i*sides+(j+1)%sides, ((i+1)%rows)*sides+(j+1)%sides, ((i+1)%rows)*sides+j))
mesh = bpy.data.meshes.new('Ribbon mesh')
mesh.from_pydata(vertices, [], faces)
obj = bpy.data.objects.new('Twisted infinity', mesh)
scene.collection.objects.link(obj)
for polygon in mesh.polygons:
    polygon.use_smooth = True
obj.rotation_euler = (.25, -.18, .48)
material = bpy.data.materials.new('Lavender satin')
material.use_nodes = True
shader = material.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.28,.085,.72,1)
shader.inputs['Metallic'].default_value = .48
shader.inputs['Roughness'].default_value = .29
shader.inputs['Coat Weight'].default_value = .31
mesh.materials.append(material)

def aim(obj):
    obj.rotation_euler = (-obj.location).to_track_quat('-Z','Y').to_euler()

for name, pos, color, energy, size in [
    ('Key',(-3,1,5),(.83,.76,1),660,4),
    ('Pink rim',(3,2,3),(1,.42,.73),480,3),
    ('Cool fill',(1,-4,2),(.43,.59,1),340,2),
]:
    data = bpy.data.lights.new(name,'AREA')
    data.energy, data.color, data.size = energy, color, size
    light = bpy.data.objects.new(name,data)
    scene.collection.objects.link(light)
    light.location = pos
    aim(light)
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
scene.collection.objects.link(cam)
cam.location = (0,-.7,7)
aim(cam)
cam.data.type, cam.data.ortho_scale = 'ORTHO', 4.25
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.samples = 96
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 700, 490
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'static' / 'ribbon.png')
bpy.ops.render.render(write_still=True)
