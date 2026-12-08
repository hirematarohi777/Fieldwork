"""Optional 3Blue1Brown ManimGL title scene for a Fieldwork demo video."""
from manimlib import FadeIn, FadeOut, Scene, Text, VGroup, DOWN


class FieldworkTitle(Scene):
    def construct(self):
        title = Text('Fieldwork', font_size=84, color='#BE98F6')
        subtitle = Text('Good work. Real impact.', font_size=32, color='#FFFFFF')
        layout = VGroup(title, subtitle).arrange(DOWN, buff=0.35)
        self.play(FadeIn(title, shift=DOWN * 0.3), FadeIn(subtitle))
        self.wait(1)
        self.play(FadeOut(layout))
